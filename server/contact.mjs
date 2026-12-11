import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createInquiryStore, InquiryError } from './inquiries.mjs';
import { createMailService, MailError } from './mail.mjs';
import { createClientAddressReader } from './client-address.mjs';

const bodyLimit = 16 * 1024;
const limits = { name: 40, phone: 30, organization: 100, cooperation: 100, message: 2000 };
const localOrigins = new Set(['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173', 'http://127.0.0.1:8787', 'http://localhost:8787', 'http://127.0.0.1:8788', 'http://localhost:8788']);
const mailbox = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/;

class RequestError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

function reply(res, status, value, headers = {}) {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(JSON.stringify(value));
}

function readBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw new RequestError(415, '请使用 JSON 提交合作需求。');
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > bodyLimit) {
    req.resume();
    throw new RequestError(413, '提交内容过长。');
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    const cleanup = () => {
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
      req.off('aborted', onAborted);
    };
    const fail = (error) => { cleanup(); req.resume(); reject(error); };
    const onData = (chunk) => {
      size += chunk.length;
      if (size > bodyLimit) fail(new RequestError(413, '提交内容过长。'));
      else chunks.push(chunk);
    };
    const onError = () => fail(new RequestError(400, '提交内容无法读取。'));
    const onAborted = () => fail(new RequestError(400, '提交已中断。'));
    const onEnd = () => {
      cleanup();
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new RequestError(400, '提交内容格式无效。')); }
    };
    req.on('data', onData);
    req.once('end', onEnd);
    req.once('error', onError);
    req.once('aborted', onAborted);
  });
}

function validate(body, headerKey) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError(400, '请填写合作需求。');
  if (typeof body.website !== 'undefined' && (typeof body.website !== 'string' || body.website.trim())) throw new RequestError(400, '提交未通过验证。');
  const errors = {};
  const clean = {};
  for (const [field, max] of Object.entries(limits)) {
    if (typeof body[field] !== 'string' || body[field].length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(body[field])) errors[field] = '请检查填写内容及长度。';
    clean[field] = typeof body[field] === 'string' ? body[field].trim() : '';
    if (field !== 'message' && /[\r\n]/.test(clean[field])) errors[field] = '请填写单行信息。';
  }
  if (!clean.name) errors.name = '请填写您的姓名。';
  if (!clean.phone || !/^(?=.{6,30}$)(?:[+\d]|\(\d+\))[\d\s()+-]*$/.test(clean.phone) || clean.phone.replace(/\D/g, '').length < 7) errors.phone = '请填写有效的联系电话。';
  if (!clean.message) errors.message = '请填写项目需求。';
  if (Object.keys(errors).length) throw new RequestError(400, '请完善标注的必填信息。', errors);
  const key = headerKey || body.requestId;
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(key) || (body.requestId && body.requestId !== key)) throw new RequestError(400, '提交标识无效，请刷新后重试。');
  return { clean, key };
}

const loopbackHost = (hostname) => ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname);

function isOriginAllowed(origin, hostHeader, allowedSet) {
  if (typeof origin !== 'string' || !origin) return false;
  try {
    const url = new URL(origin);
    if (!['https:', 'http:'].includes(url.protocol) || url.origin !== origin) return false;
    if (allowedSet) return allowedSet.has(origin);
    if (localOrigins.has(origin)) return true;
    return loopbackHost(url.hostname) && (!hostHeader || url.host === hostHeader);
  } catch {
    return false;
  }
}

function origins(env) {
  if (!env.CONTACT_ALLOWED_ORIGINS?.trim()) return null;
  const values = env.CONTACT_ALLOWED_ORIGINS.split(',').map((value) => value.trim()).filter(Boolean);
  try {
    if (!values.length || values.some((value) => { const url = new URL(value); return !['https:', 'http:'].includes(url.protocol) || url.origin !== value; })) return new Set();
    return new Set(values);
  } catch { return new Set(); }
}

/** Same-origin contact endpoint. Inject sendMail in local tests; production uses SMTP. */
export function createContactHandler({ env = process.env, sendMail, dataDir, mailService, mailDataDir } = {}) {
  const mail = mailService || createMailService({ env, dataDir: mailDataDir });
  const allowed = origins(env);
  const inquiries = createInquiryStore({ env, dataDir });
  const attempts = new Map();
  const phoneAttempts = new Map();
  const recentContents = new Map();
  const autoMailTimestamps = [];
  const maxHourlyAutoMails = Number.isInteger(Number(env.CONTACT_MAX_EMAILS_PER_HOUR)) && Number(env.CONTACT_MAX_EMAILS_PER_HOUR) > 0
    ? Number(env.CONTACT_MAX_EMAILS_PER_HOUR)
    : 15;
  const maxDailyAutoMails = Number.isInteger(Number(env.CONTACT_MAX_EMAILS_PER_DAY)) && Number(env.CONTACT_MAX_EMAILS_PER_DAY) > 0
    ? Number(env.CONTACT_MAX_EMAILS_PER_DAY)
    : 60;
  const clientAddress = createClientAddressReader(env);

  return async (req, res, next) => {
    if ((req.url || '').split('?')[0] !== '/api/contact') {
      if (next) next();
      else reply(res, 404, { ok: false, message: '接口不存在。' });
      return;
    }
    if (req.method !== 'POST') { reply(res, 405, { ok: false, message: '请通过表单提交。' }, { Allow: 'POST' }); return; }
    const origin = req.headers.origin;
    if (!isOriginAllowed(origin, req.headers.host, allowed)) { req.resume(); reply(res, 403, { ok: false, message: '请求来源未通过验证。' }); return; }
    try {
      const body = await readBody(req);
      const { clean, key } = validate(body, req.headers['idempotency-key']);
      let config;
      try { config = await mail.current(); }
      catch (error) { if (!(error instanceof MailError)) throw error; /* A damaged mail configuration must not lose a lead. */ }
      const configured = Boolean(config?.enabled && config.password && config.sender && config.username && config.host);
      const now = Date.now();
      for (const [ip, value] of attempts) if (value.expires < now) attempts.delete(ip);
      for (const [ph, value] of phoneAttempts) if (value.expires < now) phoneAttempts.delete(ph);
      for (const [hash, expires] of recentContents) if (expires < now) recentContents.delete(hash);
      while (autoMailTimestamps.length > 0 && autoMailTimestamps[0] <= now - 24 * 60 * 60 * 1000) autoMailTimestamps.shift();

      const ip = clientAddress(req);
      const phoneKey = clean.phone.replace(/\D/g, '');
      const contentKey = createHash('sha256')
        .update(`${phoneKey}\n${clean.message.toLowerCase().replace(/\s+/g, ' ')}`)
        .digest('hex');

      let shouldAutoEmail = false;
      const recipientAddress = config?.recipient || (mailbox.test(env.CONTACT_EMAIL || '') ? env.CONTACT_EMAIL : '');
      const receipt = await inquiries.receive(key, clean, recipientAddress, configured, () => {
        const count = attempts.get(ip) || { count: 0, expires: now + 10 * 60 * 1000 };
        if (count.count >= 5) throw new RequestError(429, '发送过于频繁，请稍后再试。');
        if (!attempts.has(ip) && attempts.size >= 1000) throw new RequestError(503, '当前咨询较多，请稍后再试。');

        if (recentContents.has(contentKey)) {
          throw new RequestError(429, '相同的合作需求已收到，无需重复提交。');
        }
        const phoneCount = phoneAttempts.get(phoneKey) || { count: 0, expires: now + 10 * 60 * 1000 };
        if (phoneCount.count >= 2) {
          throw new RequestError(429, '该联系电话短时间内提交过多，请稍后再试。');
        }
        if ((!phoneAttempts.has(phoneKey) && phoneAttempts.size >= 2000) || recentContents.size >= 2000) {
          throw new RequestError(503, '当前咨询较多，请稍后再试。');
        }

        count.count++;
        attempts.set(ip, count);
        phoneCount.count++;
        phoneAttempts.set(phoneKey, phoneCount);
        recentContents.set(contentKey, now + 30 * 60 * 1000);

        if (configured) {
          const hourlyCount = autoMailTimestamps.filter((ts) => ts > now - 60 * 60 * 1000).length;
          if (hourlyCount < maxHourlyAutoMails && autoMailTimestamps.length < maxDailyAutoMails) {
            shouldAutoEmail = true;
            autoMailTimestamps.push(now);
          }
        }
      });

      // If global auto-email circuit breaker tripped, downgrade email status to 'unconfigured'
      // so the lead stays safely stored in the admin inbox without triggering an SMTP flood.
      if (receipt.created && configured && !shouldAutoEmail && receipt.attemptId) {
        await inquiries.recordDelivery(receipt.record.id, { status: 'unconfigured', attempts: 0 }, receipt.attemptId).catch(() => {});
      }

      // Receipt is durable before SMTP starts. Browser timeouts and retries cannot
      // lose a lead or resend it; mail status is visible in the private inbox.
      if (receipt.created && shouldAutoEmail) void (async () => {
        let outcome;
        try {
          await mail.sendInquiry(config, clean, sendMail, { receivedAt: receipt.record.receivedAt });
          outcome = { status: 'sent', sentAt: new Date().toISOString(), deliveryId: randomUUID() };
        } catch {
          outcome = { status: 'failed' };
        }
        await inquiries.recordDelivery(receipt.record.id, outcome, receipt.attemptId);
      })().catch(() => { /* Keep the durable receipt; an unconfirmed attempt is never marked sent. */ });
      const effectiveEmailStatus = receipt.created && configured && !shouldAutoEmail ? 'unconfigured' : receipt.record.email.status;
      reply(res, receipt.created ? 201 : 200, { ok: true, received: true, inquiryId: receipt.record.id, emailStatus: effectiveEmailStatus });
    } catch (error) {
      const known = error instanceof RequestError || error instanceof InquiryError;
      reply(res, known ? error.status : 500, { ok: false, message: known ? error.message : '暂时无法提交，请稍后重试。', ...(known && error.errors ? { errors: error.errors } : {}) }, error.status === 429 ? { 'Retry-After': '600' } : {});
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.CONTACT_PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid CONTACT_PORT');
  const server = createServer(createContactHandler());
  server.requestTimeout = 30000;
  server.headersTimeout = 10000;
  server.listen(port, '127.0.0.1', () => console.log(`Contact mail server listening on http://127.0.0.1:${port}`));
}
