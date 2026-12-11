import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { open, readFile, readdir, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import nodemailer from 'nodemailer';
import { withFileLock } from './file-lock.mjs';

const mailbox = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/;
const plainHost = /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/;
const controls = /[\u0000-\u001f\u007f]/;
const feishuHost = 'smtp.feishu.cn';
const requestPattern = /^[A-Za-z0-9_-]{8,128}$/;
const aad = Buffer.from('zhifan-mail-settings-v1');

export class MailError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function complete(value) {
  return mailbox.test(value.recipient) && mailbox.test(value.sender) && plainHost.test(value.host)
    && Number.isInteger(value.port) && value.port > 0 && value.port < 65536 && typeof value.secure === 'boolean'
    && typeof value.username === 'string' && value.username.length > 0 && value.username.length <= 320
    && !controls.test(value.username) && typeof value.password === 'string' && value.password.length > 0;
}

function environment(env) {
  const port = Number(env.SMTP_PORT || 465);
  const host = (env.SMTP_HOST || feishuHost).trim();
  const sender = (env.SMTP_FROM || env.SMTP_USER || '').trim();
  const secureValue = env.SMTP_SECURE || (port === 465 ? 'true' : 'false');
  const value = {
    version: 0, provider: host === feishuHost ? 'feishu' : 'custom',
    recipient: (env.CONTACT_EMAIL || 'admin@xishengai.com').trim(), sender, host, port,
    secure: secureValue === 'true', username: (env.SMTP_USER || sender).trim(), password: env.SMTP_PASS || '',
    source: ['SMTP_HOST', 'SMTP_USER', 'SMTP_FROM', 'SMTP_PASS'].some((key) => Boolean(env[key])) ? 'environment' : 'default',
  };
  // A host must have been deliberately supplied before legacy configuration can send.
  value.enabled = Boolean(env.SMTP_HOST && ['true', 'false'].includes(secureValue) && complete(value));
  return value;
}

function expose(value) {
  const { password, ...settings } = value;
  return { ...settings, passwordSet: Boolean(password), configured: complete(value) };
}

/** Private configuration and mail delivery. All returned public settings omit credentials. */
export function createMailService({ env = process.env, dataDir, createTransport = (options) => nodemailer.createTransport(options) } = {}) {
  const directory = resolve(dataDir || env.MAIL_SETTINGS_DIR || '.data/mail');
  const settingsPath = join(directory, 'settings.json');
  const keyPath = join(directory, '.key');
  const initializedPath = join(directory, '.initialized');
  let initialized = false;
  const throttles = new Map();

  async function atomicWrite(path, value) {
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
      const handle = await open(temp, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify(value, null, 2) + '\n'); await handle.sync(); }
      finally { await handle.close(); }
      await rename(temp, path);
    } finally { await unlink(temp).catch(() => {}); }
  }

  const lock = (name, action) => withFileLock(join(directory, `${name}.lock`), action, {
    busyError: () => new MailError(409, '邮件设置暂时无法更新，请稍后重试；如持续出现，请检查私有配置存储。'),
  });

  async function markInitialized() {
    // Persist before writing the configuration, including disabled setups with
    // no encryption key. A missing configuration must never re-enable legacy SMTP.
    initialized = true;
    let handle;
    try {
      handle = await open(initializedPath, 'wx', 0o600);
      await handle.writeFile(JSON.stringify({ schema: 1, initializedAt: new Date().toISOString() }) + '\n');
      await handle.sync();
    } catch (error) {
      if (error.code !== 'EEXIST') throw new MailError(503, '邮件设置初始化状态暂时无法保存，请检查私有配置存储。');
    } finally { await handle?.close(); }
  }

  async function uninitializedSettings() {
    if (initialized) throw new MailError(503, '已保存的邮件设置缺失，通知已停止，请恢复私有配置。');
    let entries;
    try { entries = await readdir(directory); }
    catch (error) {
      if (error.code === 'ENOENT') return environment(env);
      throw new MailError(503, '邮件设置暂时无法读取，请检查私有配置存储。');
    }
    if (entries.some((name) => name === '.initialized' || name === '.key' || /^settings\.json(?:\.|$)/.test(name))) {
      initialized = true;
      throw new MailError(503, '已保存的邮件设置缺失，通知已停止，请恢复私有配置。');
    }
    return environment(env);
  }

  async function secretKey(create = false) {
    try {
      const value = await readFile(keyPath);
      if (value.length !== 32) throw new Error('Invalid key');
      return value;
    } catch (error) {
      if (error.code !== 'ENOENT' || !create) throw new MailError(503, '邮件凭据暂时无法读取，请检查私有配置存储。');
      const value = randomBytes(32);
      try {
        const handle = await open(keyPath, 'wx', 0o600);
        try { await handle.writeFile(value); await handle.sync(); } finally { await handle.close(); }
        return value;
      } catch (failure) {
        if (failure.code === 'EEXIST') return secretKey();
        throw failure;
      }
    }
  }

  async function encode(password) {
    if (!password) return null;
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', await secretKey(true), iv);
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
    return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') };
  }

  async function decode(value) {
    if (value === null) return '';
    const decipher = createDecipheriv('aes-256-gcm', await secretKey(), Buffer.from(value.iv, 'base64'));
    decipher.setAAD(aad);
    decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(value.ciphertext, 'base64')), decipher.final()]).toString('utf8');
  }

  async function current() {
    let text;
    try { text = await readFile(settingsPath, 'utf8'); }
    catch (error) {
      if (error.code === 'ENOENT') return uninitializedSettings();
      throw new MailError(503, '邮件设置暂时无法读取，请检查私有配置存储。');
    }
    try {
      // Migrate existing installations without changing their configuration.
      // Even an unreadable legacy file is evidence that this is not a new setup.
      await markInitialized();
      const stored = JSON.parse(text);
      if (stored.schema !== 1 || !Number.isSafeInteger(stored.version) || stored.version < 1
        || !['feishu', 'custom'].includes(stored.provider) || typeof stored.enabled !== 'boolean'
        || typeof stored.recipient !== 'string' || !mailbox.test(stored.recipient)
        || typeof stored.sender !== 'string' || typeof stored.username !== 'string'
        || typeof stored.host !== 'string' || !plainHost.test(stored.host)
        || !Number.isInteger(stored.port) || stored.port < 1 || stored.port > 65535 || typeof stored.secure !== 'boolean') throw new Error('Invalid settings');
      const password = await decode(stored.secret);
      const value = { version: stored.version, provider: stored.provider, enabled: stored.enabled, recipient: stored.recipient,
        sender: stored.sender, username: stored.username, host: stored.host, port: stored.port, secure: stored.secure, password, source: 'saved' };
      if (value.enabled && !complete(value)) throw new Error('Invalid enabled settings');
      return value;
    } catch (error) {
      if (error instanceof MailError) throw error;
      throw new MailError(503, '邮件设置暂时无法读取，请检查私有配置存储。');
    }
  }

  function throttle(action, maximum, interval) {
    const now = Date.now();
    const previous = throttles.get(action);
    const value = previous && previous.until > now ? previous : { count: 0, until: now + interval };
    if (value.count >= maximum) throw new MailError(429, '邮件操作过于频繁，请稍后再试。');
    value.count++;
    throttles.set(action, value);
  }

  function validVersion(input, previous) {
    if (!input || !Number.isSafeInteger(input.version) || input.version < 0) throw new MailError(400, '邮件设置版本无效，请重新载入。');
    if (input.version !== previous.version) throw new MailError(409, '邮件设置已被其他窗口修改，请重新载入后操作。');
  }

  async function required(input) {
    const value = await current();
    validVersion(input, value);
    if (!complete(value)) throw new MailError(400, '请先保存完整的发件邮箱与授权码。');
    return value;
  }

  async function transportAction(config, action) {
    let transport;
    try {
      transport = createTransport({ host: config.host, port: config.port, secure: config.secure, requireTLS: !config.secure,
        auth: { user: config.username, pass: config.password }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
        disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false });
      return await action(transport);
    } catch (error) {
      if (error instanceof MailError) throw error;
      const auth = error?.code === 'EAUTH';
      throw new MailError(502, auth ? '邮箱认证未通过，请检查发件账号和授权码。' : '邮件操作未确认完成，请检查邮箱服务和网络后重试。');
    } finally { try { transport?.close?.(); } catch { /* Closing a connection cannot retract an accepted delivery. */ } }
  }

  async function deliver(config, subject, text, sendMail) {
    const mail = { from: { name: '智帆科技官网', address: config.sender }, to: config.recipient, subject, text,
      disableFileAccess: true, disableUrlAccess: true };
    const info = sendMail ? await sendMail(mail) : await transportAction(config, (transport) => transport.sendMail(mail));
    const accepted = info?.accepted || [];
    const address = (value) => typeof value === 'string' ? value : value?.address;
    if (accepted.length !== 1 || address(accepted[0])?.toLowerCase() !== config.recipient.toLowerCase() || info?.rejected?.length) {
      throw new MailError(502, '邮件服务器未确认接收目标邮箱，请核对邮箱后重试。');
    }
  }

  return {
    current,
    async deliveryConfig(input) {
      const config = await current();
      if (input) validVersion(input, config);
      return complete(config) ? config : null;
    },
    async view() { return expose(await current()); },
    async save(input) {
      throttle('save', 30, 60000);
      return lock('settings', async () => {
        const previous = await current();
        validVersion(input, previous);
        if (!['feishu', 'custom'].includes(input.provider) || typeof input.enabled !== 'boolean' || typeof input.secure !== 'boolean') throw new MailError(400, '请检查邮箱服务和通知开关。');
        const text = (field, max) => {
          const value = input[field];
          if (typeof value !== 'string' || value.length > max || controls.test(value)) throw new MailError(400, '请检查邮箱设置的格式和长度。');
          return value.trim();
        };
        const sender = text('sender', 320);
        const recipient = text('recipient', 320);
        const host = input.provider === 'feishu' ? feishuHost : text('host', 253);
        const port = input.provider === 'feishu' ? 465 : input.port;
        const secure = input.provider === 'feishu' ? true : input.secure;
        const username = input.username === undefined ? (previous.sender === sender && previous.username ? previous.username : sender) : text('username', 320);
        if (!mailbox.test(recipient) || (sender && !mailbox.test(sender)) || !plainHost.test(host)
          || !Number.isInteger(port) || port < 1 || port > 65535) throw new MailError(400, '请填写有效的邮箱、服务器和端口。');
        if (input.password !== undefined && (typeof input.password !== 'string' || input.password.length > 2048 || controls.test(input.password))) throw new MailError(400, '请检查授权码的格式和长度。');
        const provided = typeof input.password === 'string' && input.password.length > 0;
        const sameAccount = previous.sender === sender && previous.username === username && previous.host.toLowerCase() === host.toLowerCase() && previous.port === port && previous.secure === secure;
        const password = provided ? input.password : sameAccount ? previous.password : '';
        const next = { version: previous.version + 1, provider: input.provider, enabled: input.enabled, recipient, sender, username, host, port, secure, password, source: 'saved' };
        if (next.enabled && !complete(next)) throw new MailError(400, sameAccount ? '开启通知前，请填写发件邮箱和授权码。' : '更换发件账号或服务器后，请重新填写授权码。');
        const { password: omitted, source, ...stored } = next;
        await markInitialized();
        await atomicWrite(settingsPath, { schema: 1, ...stored, secret: await encode(password) });
        return expose(next);
      });
    },
    async verify(input) {
      const config = await required(input);
      throttle('verify', 5, 60000);
      await transportAction(config, (transport) => transport.verify());
      return { message: '邮箱连接与认证成功，未发送邮件。' };
    },
    async test(input) {
      if (!input || typeof input.requestId !== 'string' || !requestPattern.test(input.requestId)) throw new MailError(400, '测试标识无效，请重新操作。');
      const config = await required(input);
      const id = createHash('sha256').update(input.requestId).digest('hex');
      const path = join(directory, `test-${id}.json`);
      const previous = await lock(`test-${id}`, async () => {
        let value;
        try { value = JSON.parse(await readFile(path, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw new MailError(503, '测试邮件状态暂时无法读取。'); }
        if (value) {
          if (value.version !== config.version) throw new MailError(409, '测试标识对应的配置已变化，请重新操作。');
          return value;
        }
        throttle('test', 3, 5 * 60000);
        await atomicWrite(path, { version: config.version, status: 'sending', attemptedAt: new Date().toISOString() });
        return null;
      });
      if (previous?.status === 'sent') return { message: '这封测试邮件已被邮件服务器接收，请到收件箱查看。' };
      if (previous) throw new MailError(409, '这次测试已提交，发送状态未确认。请先检查收件箱，避免重复发送。');
      try {
        await deliver(config, '智帆科技官网｜邮件通知测试', '这是一封由官网管理员主动发送的测试邮件。\n\n收到此邮件后，即可确认官网邮件通知的收件链路。此邮件不包含合作需求或用户资料。');
        await atomicWrite(path, { version: config.version, status: 'sent', attemptedAt: new Date().toISOString() });
      } catch (error) {
        await atomicWrite(path, { version: config.version, status: 'unknown', attemptedAt: new Date().toISOString() }).catch(() => {});
        if (error instanceof MailError) throw error;
        throw new MailError(502, '测试邮件发送状态未确认，请先检查收件箱。');
      }
      return { message: '测试邮件已被邮件服务器接收，请到收件箱查看。' };
    },
    async sendInquiry(config, contact, sendMail) {
      const labels = { name: '姓名', phone: '联系电话', organization: '单位或团队', cooperation: '合作方向', message: '项目需求' };
      await deliver(config, '智帆科技官网｜新的合作需求', '官网合作需求\n\n' + Object.entries(labels).map(([field, label]) => `${label}：${contact[field] || '未填写'}`).join('\n\n'), sendMail);
    },
    throttleSend() { throttle('send', 20, 5 * 60000); },
  };
}
