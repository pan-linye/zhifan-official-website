import { createHash, randomUUID } from 'node:crypto';
import { readFile, open, rename, unlink, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { withFileLock } from './file-lock.mjs';

const idPattern = /^[a-f0-9]{64}$/;
const statuses = ['new', 'in_progress', 'done'];
const emailStatuses = ['sending', 'sent', 'failed', 'unconfigured', 'unknown'];
export class InquiryError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Private, durable records shared by the contact endpoint and authenticated admin. */
export function createInquiryStore({ env = process.env, dataDir } = {}) {
  const directory = resolve(dataDir || env.CONTACT_DATA_DIR || '.data/contact');
  const pathFor = (id) => {
    if (!idPattern.test(id)) throw new InquiryError(404, '需求不存在。');
    return join(directory, `${id}.json`);
  };
  async function read(id) {
    try {
      const value = JSON.parse(await readFile(pathFor(id), 'utf8'));
      if (value.schema !== 1 || value.id !== id || !statuses.includes(value.status) || !Number.isInteger(value.version) || !emailStatuses.includes(value.email?.status) || typeof value.payloadHash !== 'string' || typeof value.contact?.message !== 'string') throw new Error('Invalid inquiry');
      return value;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      if (error instanceof InquiryError) throw error;
      throw new InquiryError(503, '需求记录暂时无法读取，请检查内容存储。');
    }
  }
  const lock = (id, action) => withFileLock(`${pathFor(id)}.lock`, action, {
    busyError: () => new InquiryError(409, '需求暂时无法保存，请稍后重试；如持续出现，请联系管理员检查存储。'),
  });
  async function write(value) {
    const path = pathFor(value.id);
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
      const handle = await open(temp, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify(value, null, 2) + '\n'); await handle.sync(); } finally { await handle.close(); }
      await rename(temp, path);
    } finally { await unlink(temp).catch(() => {}); }
  }
  function expose(value) {
    const { schema, payloadHash, ...record } = value;
    // A process may stop after SMTP accepts mail but before saving confirmation.
    // Never turn an interrupted attempt into an automatic duplicate delivery.
    const { attemptId, ...publicEmail } = record.email;
    const email = record.email.status === 'sending' && Date.now() - Date.parse(record.email.attemptedAt) > 90000
      ? { ...publicEmail, status: 'unknown' } : publicEmail;
    return { ...record, email };
  }
  return {
    async receive(key, contact, recipient, configured, beforeCreate = () => {}) {
      const id = createHash('sha256').update(key).digest('hex');
      const payloadHash = createHash('sha256').update(JSON.stringify(contact)).digest('hex');
      return lock(id, async () => {
        const previous = await read(id);
        if (previous) {
          if (previous.payloadHash !== payloadHash) throw new InquiryError(409, '提交内容已变化，请重新提交。');
          return { created: false, record: expose(previous) };
        }
        await beforeCreate();
        const now = new Date().toISOString();
        const attemptId = configured ? randomUUID() : undefined;
        const record = { schema: 1, id, payloadHash, receivedAt: now, updatedAt: now, version: 1, contact, status: 'new', note: '', email: { status: configured ? 'sending' : 'unconfigured', recipient, attempts: configured ? 1 : 0, ...(configured ? { attemptedAt: now, attemptId } : {}) } };
        await write(record);
        return { created: true, record: expose(record), ...(attemptId ? { attemptId } : {}) };
      });
    },
    async beginDelivery(id, input, recipient) {
      if (!input || !Number.isSafeInteger(input.version) || input.version < 1 || (input.confirmUncertain !== undefined && typeof input.confirmUncertain !== 'boolean')) throw new InquiryError(400, '发送参数无效，请重新载入需求。');
      return lock(id, async () => {
        const value = await read(id);
        if (!value) throw new InquiryError(404, '需求不存在。');
        if (value.version !== input.version) throw new InquiryError(409, '这份需求已发生变化，请重新载入后再发送。');
        const visible = expose(value);
        if (visible.email.status === 'sent') throw new InquiryError(409, '这份需求已经发送，不会重复发信。');
        if (visible.email.status === 'sending') throw new InquiryError(409, '邮件正在发送，请等待结果。');
        if (visible.email.attempts > 0 && !input.confirmUncertain) throw new InquiryError(409, '上次发送结果未确认，请先核对收件箱，再明确确认补发。');
        const now = new Date().toISOString();
        const attemptId = randomUUID();
        const { sentAt, deliveryId, ...previousEmail } = value.email;
        const next = { ...value, version: value.version + 1, updatedAt: now,
          email: { ...previousEmail, status: 'sending', recipient, attempts: (value.email.attempts || 0) + 1, attemptedAt: now, attemptId } };
        await write(next);
        return { record: expose(next), attemptId };
      });
    },
    async recordDelivery(id, outcome, attemptId) {
      return lock(id, async () => {
        const value = await read(id);
        if (!value) throw new InquiryError(404, '需求不存在。');
        // A delayed completion must not overwrite a later, explicitly requested attempt.
        if (attemptId && (value.email.status !== 'sending' || value.email.attemptId !== attemptId)) throw new InquiryError(409, '发送记录已更新，请重新载入。');
        const next = { ...value, version: value.version + 1, updatedAt: new Date().toISOString(), email: { ...value.email, ...outcome } };
        await write(next);
        return expose(next);
      });
    },
    async list({ query = '', status = 'all', page = 1 } = {}) {
      if (!['all', ...statuses].includes(status) || !Number.isInteger(page) || page < 1 || page > 10000 || query.length > 100) throw new InquiryError(400, '筛选条件无效。');
      let names;
      try { names = await readdir(directory); } catch (error) { if (error.code !== 'ENOENT') throw error; names = []; }
      const all = [];
      for (const name of names.filter((name) => /^[a-f0-9]{64}\.json$/.test(name))) {
        const value = await read(name.slice(0, -5));
        if (value) all.push(expose(value));
      }
      const needle = query.trim().toLowerCase();
      const filtered = all.filter((value) => (status === 'all' || status === value.status) && Object.values(value.contact).join(' ').toLowerCase().includes(needle)).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || a.id.localeCompare(b.id));
      const pageSize = 30;
      return { inquiries: filtered.slice((page - 1) * pageSize, page * pageSize).map(({ note, contact, ...value }) => ({ ...value, contact: { name: contact.name, phone: contact.phone, organization: contact.organization, cooperation: contact.cooperation }, excerpt: contact.message.slice(0, 100) })), total: filtered.length, newCount: all.filter((value) => value.status === 'new').length, page, pageSize };
    },
    async exportAll({ query = '', status = 'all' } = {}) {
      if (!['all', ...statuses].includes(status) || query.length > 100) throw new InquiryError(400, '筛选条件无效。');
      let names;
      try { names = await readdir(directory); } catch (error) { if (error.code !== 'ENOENT') throw error; names = []; }
      const all = [];
      for (const name of names.filter((name) => /^[a-f0-9]{64}\.json$/.test(name))) {
        const value = await read(name.slice(0, -5));
        if (value) all.push(expose(value));
      }
      const needle = query.trim().toLowerCase();
      return all
        .filter((value) => (status === 'all' || status === value.status) && Object.values(value.contact).join(' ').toLowerCase().includes(needle))
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || a.id.localeCompare(b.id));
    },
    async get(id) {
      const value = await read(id);
      if (!value) throw new InquiryError(404, '需求不存在。');
      return expose(value);
    },
    async update(id, input) {
      if (!input || !statuses.includes(input.status) || typeof input.note !== 'string' || input.note.length > 4000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(input.note) || !Number.isInteger(input.version)) throw new InquiryError(400, '请检查处理状态和备注（最多 4000 字）。');
      return lock(id, async () => {
        const value = await read(id);
        if (!value) throw new InquiryError(404, '需求不存在。');
        if (value.version !== input.version) throw new InquiryError(409, '这份需求已被其他窗口修改，输入已保留。请重新载入后再保存。');
        const next = { ...value, status: input.status, note: input.note.trim(), version: value.version + 1, updatedAt: new Date().toISOString() };
        await write(next);
        return expose(next);
      });
    },
  };
}
