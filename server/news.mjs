import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile, rename, open, unlink, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createInquiryStore, InquiryError } from './inquiries.mjs';
import { createMailService, MailError } from './mail.mjs';
import { createClientAddressReader } from './client-address.mjs';
import { withFileLock } from './file-lock.mjs';

const scrypt = promisify(scryptCallback);
const cookieName = 'zhifan_news_session';
const sessionAge = 8 * 60 * 60 * 1000;
const imageTypes = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const fields = { title: 180, source: 80, category: 40, summary: 800, body: 12000, url: 2000, cover: 2000 };
const idPattern = /^[a-zA-Z0-9_-]{1,100}$/;
const mediaPattern = /^\/api\/news\/media\/([a-f0-9-]{36}\.(?:jpg|png|webp))$/;
const bundledCoverPattern = /^\/company\/news-\d{8}\/[a-z0-9-]+\.(?:jpg|png|webp)$/;
const loopback = (host) => ['localhost', '127.0.0.1', '[::1]', '::1', '::ffff:127.0.0.1'].includes(host);

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function json(res, status, body, extra = {}) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(JSON.stringify(body));
}
async function body(req, max = 24 * 1024, binary = false) {
  if (!binary && !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw new ApiError(415, '请求格式不正确。');
  if (Number(req.headers['content-length']) > max) { req.resume(); throw new ApiError(413, '文件或内容过大。'); }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) { req.resume(); throw new ApiError(413, '文件或内容过大。'); }
    chunks.push(chunk);
  }
  const value = Buffer.concat(chunks);
  if (binary) return value;
  try { return JSON.parse(value.toString('utf8')); } catch { throw new ApiError(400, '内容格式无效。'); }
}
function safeUrl(value, cover = false) {
  if (cover && (value === '' || mediaPattern.test(value) || bundledCoverPattern.test(value))) return true;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
function articleInput(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, '请填写新闻信息。');
  const clean = {};
  for (const [key, length] of Object.entries(fields)) {
    const text = value[key] ?? '';
    if (typeof text !== 'string' || text.length > length || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new ApiError(400, '请检查内容长度及特殊字符。');
    clean[key] = text.trim();
    if (!['summary', 'body'].includes(key) && /[\r\n]/.test(clean[key])) throw new ApiError(400, '标题、来源与链接请使用单行文字。');
  }
  if (!clean.title || !clean.source || !clean.category || !safeUrl(clean.url) || !safeUrl(clean.cover, true)) throw new ApiError(400, '请填写标题、来源、分类和有效的原文链接。');
  if (typeof value.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.date) || !Number.isFinite(Date.parse(value.date)) || new Date(value.date).toISOString().slice(0, 10) !== value.date) throw new ApiError(400, '请选择有效的新闻日期。');
  if (!['company', 'industry'].includes(value.scope) || !['draft', 'published'].includes(value.status)) throw new ApiError(400, '新闻分组或状态无效。');
  if (value.format && value.format !== 'video') throw new ApiError(400, '内容类型无效。');
  return { ...clean, date: value.date, scope: value.scope, status: value.status, ...(value.format ? { format: value.format } : {}) };
}
async function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `scrypt:${salt}:${key.toString('hex')}`;
}
async function verifyPassword(password, hash) {
  const [, salt, encoded] = hash.split(':');
  if (!salt || !encoded || !/^[a-f0-9]{128}$/.test(encoded)) return false;
  const key = await scrypt(password, salt, 64);
  return timingSafeEqual(key, Buffer.from(encoded, 'hex'));
}
function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) throw new ApiError(400, '密码需为 6—128 个字符。');
}
const digest = (token) => createHash('sha256').update(token).digest('hex');
function tokenMatches(actual, expected) {
  if (typeof actual !== 'string') return false;
  return timingSafeEqual(Buffer.from(digest(actual)), Buffer.from(digest(expected)));
}
function sortArticles(articles) {
  return [...articles].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
}

/** File-backed news service. Runtime content is separate from the source seed. */
export function createNewsHandler({ env = process.env, dataDir, contactDataDir, mailDataDir, mailService } = {}) {
  const directory = resolve(dataDir || env.NEWS_DATA_DIR || '.data/news');
  const contentPath = join(directory, 'articles.json');
  const initializedPath = join(directory, '.initialized');
  const authPath = join(directory, 'auth.json');
  const uploadsPath = join(directory, 'uploads');
  const inquiries = createInquiryStore({ env, dataDir: contactDataDir });
  const mail = mailService || createMailService({ env, dataDir: mailDataDir });
  const sessions = new Map();
  const attempts = new Map();
  const clientAddress = createClientAddressReader(env);
  const allowed = new Set((env.NEWS_ALLOWED_ORIGINS || '').split(',').map((item) => item.trim()).filter(Boolean));

  function requestOrigin(req, localOnly = false) {
    try {
      const value = req.headers.origin;
      if (typeof value !== 'string') throw new Error();
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value || url.host !== req.headers.host) throw new Error();
      if (localOnly) {
        if (!loopback(url.hostname) || !loopback(req.socket.remoteAddress) || req.headers.forwarded || req.headers['x-forwarded-for'] || req.headers['x-forwarded-host']) throw new Error();
      } else if (allowed.size ? !allowed.has(value) : !loopback(url.hostname)) throw new Error();
      return url;
    } catch { throw new ApiError(403, '请求来源未通过验证。'); }
  }
  function localSetup(req) {
    requestOrigin(req, true);
    return true;
  }
  function cookie(token, req, remove = false) {
    const secure = req.socket.encrypted || req.headers.origin?.startsWith('https://');
    return `${cookieName}=${remove ? '' : token}; Path=/api/news; HttpOnly; SameSite=Strict; Max-Age=${remove ? 0 : sessionAge / 1000}${secure ? '; Secure' : ''}`;
  }
  function session(req, csrf = false) {
    const token = (req.headers.cookie || '').split(';').map((item) => item.trim()).find((item) => item.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1) || '';
    const key = digest(token);
    const value = sessions.get(key);
    if (!value || value.expires <= Date.now()) { sessions.delete(key); throw new ApiError(401, '登录已失效，请重新登录。'); }
    if (csrf && !tokenMatches(req.headers['x-csrf-token'], value.csrf)) throw new ApiError(403, '操作校验失败，请重新登录。');
    return { ...value, key };
  }
  function issueSession(req, res) {
    for (const [key, value] of sessions) if (value.expires <= Date.now()) sessions.delete(key);
    if (sessions.size >= 20) sessions.delete(sessions.keys().next().value);
    const token = randomBytes(32).toString('hex');
    const csrf = randomBytes(32).toString('hex');
    sessions.set(digest(token), { csrf, expires: Date.now() + sessionAge });
    json(res, 200, { ok: true, authenticated: true, csrf }, { 'Set-Cookie': cookie(token, req) });
  }
  const lock = (action) => withFileLock(join(directory, '.write-lock'), action, {
    busyError: () => new ApiError(409, '内容暂时无法保存，请稍后重试；如持续出现，请检查内容存储。'),
  });
  async function atomicWrite(path, value) {
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
      const handle = await open(temp, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify(value, null, 2) + '\n'); await handle.sync(); } finally { await handle.close(); }
      await rename(temp, path);
    } finally { await unlink(temp).catch(() => {}); }
  }
  async function readStoredContent() {
    try {
      const raw = await readFile(contentPath, 'utf8');
      const value = JSON.parse(raw);
      if (value.schema !== 1 || !Number.isInteger(value.revision) || !Array.isArray(value.articles) || value.articles.length > 1000) throw new Error('Invalid content');
      for (const item of value.articles) {
        articleInput(item);
        if (!idPattern.test(item.id) || !Number.isInteger(item.version) || typeof item.updatedAt !== 'string') throw new Error('Invalid article');
        if (item.deletedAt !== undefined && (typeof item.deletedAt !== 'string' || !Number.isFinite(Date.parse(item.deletedAt)) || new Date(item.deletedAt).toISOString() !== item.deletedAt)) throw new Error('Invalid deletion date');
      }
      return value;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new ApiError(503, '新闻数据暂时无法读取，请检查内容存储。');
    }
  }
  async function markInitialized() {
    let handle;
    try {
      handle = await open(initializedPath, 'wx', 0o600);
      await handle.writeFile(JSON.stringify({ schema: 1, initializedAt: new Date().toISOString() }) + '\n');
      await handle.sync();
    } catch (error) {
      if (error.code !== 'EEXIST') throw new ApiError(503, '新闻存储状态暂时无法记录，请检查内容存储。');
    } finally { if (handle) await handle.close(); }
  }
  async function readContent(alreadyLocked = false) {
    const stored = await readStoredContent();
    if (stored) { await markInitialized(); return stored; }
    const initialize = async () => {
      // Initialization and all edits share the same lock. A waiting first read
      // must recheck the file rather than overwrite a completed writer.
      const latest = await readStoredContent();
      if (latest) { await markInitialized(); return latest; }
      const names = await readdir(directory);
      if (names.some((name) => name === '.initialized' || name === 'backups' || name.startsWith('articles.json'))) {
        throw new ApiError(503, '新闻数据文件缺失，已停止展示。请从已核对的备份恢复内容存储。');
      }
      const seed = JSON.parse(await readFile(new URL('../content/news.seed.json', import.meta.url), 'utf8'));
      const content = { schema: 1, revision: 0, articles: seed.map((item) => ({ ...item, cover: item.cover || '', status: 'published', version: 1, updatedAt: `${item.date}T00:00:00.000Z` })) };
      // Record initialization before writing content: an interrupted first write
      // must fail closed on the next request instead of republishing the seed.
      await markInitialized();
      await atomicWrite(contentPath, content);
      return content;
    };
    return alreadyLocked ? initialize() : lock(initialize);
  }
  async function saveContent(previous, articles) {
    const backups = join(directory, 'backups');
    await mkdir(backups, { recursive: true });
    await atomicWrite(join(backups, `${String(previous.revision).padStart(8, '0')}-${randomUUID()}.json`), previous);
    const next = { schema: 1, revision: previous.revision + 1, articles: sortArticles(articles) };
    await atomicWrite(contentPath, next);
    const files = (await readdir(backups).catch(() => [])).filter((name) => /^\d{8}-[a-f0-9-]+\.json$/.test(name)).sort();
    await Promise.all(files.slice(0, Math.max(0, files.length - 20)).map((name) => unlink(join(backups, name)).catch(() => {})));
    return next;
  }
  async function authHash() {
    if (env.NEWS_ADMIN_PASSWORD_HASH) return env.NEWS_ADMIN_PASSWORD_HASH;
    try {
      const value = JSON.parse(await readFile(authPath, 'utf8'));
      if (typeof value.passwordHash !== 'string') throw new Error();
      return value.passwordHash;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new ApiError(503, '管理员配置无法读取。');
    }
  }
  function throttle(req) {
    const now = Date.now();
    for (const [key, value] of attempts) if (value.until <= now && !value.pending) attempts.delete(key);
    const ip = clientAddress(req);
    const value = attempts.get(ip) || { count: 0, pending: 0, until: now + 15 * 60 * 1000 };
    if (value.count + value.pending >= 8 || (!attempts.has(ip) && attempts.size >= 500)) throw new ApiError(429, '登录尝试过多，请 15 分钟后重试。');
    value.pending++;
    attempts.set(ip, value);
    return (success) => {
      value.pending--;
      value.count = success ? 0 : value.count + 1;
      if (!value.pending && !value.count) attempts.delete(ip);
    };
  }

  return async (req, res, next) => {
    const path = (req.url || '').split('?')[0];
    if (path !== '/api/news' && !path.startsWith('/api/news/')) { if (next) next(); else json(res, 404, { ok: false, message: '接口不存在。' }); return; }
    try {
      const method = req.method;
      if (path === '/api/news' && method === 'GET') {
        const content = await readContent();
        const articles = sortArticles(content.articles).filter((item) => item.status === 'published' && !item.deletedAt).map(({ status, version, deletedAt, ...item }) => item);
        json(res, 200, { ok: true, revision: content.revision, articles }); return;
      }
      const media = path.match(mediaPattern);
      if (media && ['GET', 'HEAD'].includes(method)) {
        let image;
        let info;
        try {
          image = await open(join(uploadsPath, media[1]), 'r');
          info = await image.stat();
          if (!info.isFile()) throw new Error('Invalid image');
        } catch {
          if (image) await image.close();
          throw new ApiError(404, '图片不存在。');
        }
        if (res.destroyed || res.writableEnded) { await image.close(); return; }
        const type = Object.keys(imageTypes).find((item) => imageTypes[item] === media[1].split('.').pop());
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
        if (method === 'HEAD') { await image.close(); res.end(); return; }
        const stream = image.createReadStream();
        stream.on('error', () => res.destroy());
        res.on('close', () => stream.destroy());
        stream.pipe(res); return;
      }
      if (path === '/api/news/admin/session' && method === 'GET') {
        const configured = Boolean(await authHash());
        let current;
        try { current = session(req); } catch { /* A missing session is the login screen. */ }
        let setupAllowed = false;
        try {
          const host = new URL(`http://${req.headers.host}`).hostname;
          setupAllowed = !configured && loopback(host) && loopback(req.socket.remoteAddress) && !req.headers.forwarded && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'];
        } catch { /* No local setup on malformed or remote hosts. */ }
        json(res, 200, { ok: true, authenticated: Boolean(current), setupAllowed, configured, ...(current ? { csrf: current.csrf } : {}) }); return;
      }
      if (!path.startsWith('/api/news/admin/')) throw new ApiError(404, '接口不存在。');
      if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) throw new ApiError(405, '请求方式不支持。');
      if (method !== 'GET') requestOrigin(req, path === '/api/news/admin/setup' && method === 'POST');
      if (['/api/news/admin/setup', '/api/news/admin/login'].includes(path) && method === 'POST') {
        const finishAttempt = throttle(req);
        let authenticated = false;
        try {
          const input = await body(req, 2048);
          validatePassword(input?.password);
          if (path.endsWith('/setup')) {
            if (!localSetup(req)) throw new ApiError(403, '首次设置仅限本机访问。');
            await lock(async () => {
              if (await authHash()) throw new ApiError(409, '管理员已设置，请登录。');
              await atomicWrite(authPath, { passwordHash: await passwordHash(input.password) });
            });
          } else if (!await verifyPassword(input.password, await authHash() || '')) throw new ApiError(401, '密码不正确。');
          authenticated = true;
          issueSession(req, res); return;
        } finally { finishAttempt(authenticated); }
      }
      const current = session(req, method !== 'GET');
      if (path === '/api/news/admin/logout' && method === 'POST') {
        sessions.delete(current.key);
        json(res, 200, { ok: true }, { 'Set-Cookie': cookie('', req, true) }); return;
      }
      if (path === '/api/news/admin/mail-settings' && ['GET', 'PUT'].includes(method)) {
        const settings = method === 'GET' ? await mail.view() : await mail.save(await body(req, 8192));
        json(res, 200, { ok: true, settings }); return;
      }
      if (path === '/api/news/admin/mail-settings/verify' && method === 'POST') {
        const result = await mail.verify(await body(req, 2048));
        json(res, 200, { ok: true, ...result }); return;
      }
      if (path === '/api/news/admin/mail-settings/test' && method === 'POST') {
        const result = await mail.test(await body(req, 2048));
        json(res, 200, { ok: true, ...result }); return;
      }
      if (path === '/api/news/admin/inquiries' && method === 'GET') {
        const params = new URL(req.url, 'http://localhost').searchParams;
        const result = await inquiries.list({ query: params.get('q') || '', status: params.get('status') || 'all', page: Number(params.get('page') || 1) });
        json(res, 200, { ok: true, ...result }); return;
      }
      const sendInquiryPath = path.match(/^\/api\/news\/admin\/inquiries\/([a-f0-9]{64})\/send-email$/);
      if (sendInquiryPath && method === 'POST') {
        const input = await body(req, 2048);
        const config = await mail.deliveryConfig();
        if (!config) throw new MailError(400, '请先在邮件通知设置中保存发件邮箱和授权码。');
        mail.throttleSend();
        const attempt = await inquiries.beginDelivery(sendInquiryPath[1], input, config.recipient);
        let outcome;
        try {
          await mail.sendInquiry(config, attempt.record.contact);
          outcome = { status: 'sent', sentAt: new Date().toISOString(), deliveryId: randomUUID() };
        } catch { outcome = { status: 'failed' }; }
        const inquiry = await inquiries.recordDelivery(sendInquiryPath[1], outcome, attempt.attemptId);
        json(res, 200, { ok: true, inquiry, message: inquiry.email.status === 'sent'
          ? '邮件已被邮件服务器接收，请到公司邮箱查看。' : '邮件发送结果未确认，需求已保留。请先核对收件箱再决定是否补发。' }); return;
      }
      const inquiryPath = path.match(/^\/api\/news\/admin\/inquiries\/([a-f0-9]{64})$/);
      if (inquiryPath && ['GET', 'PUT'].includes(method)) {
        const inquiry = method === 'GET' ? await inquiries.get(inquiryPath[1]) : await inquiries.update(inquiryPath[1], await body(req));
        json(res, 200, { ok: true, inquiry }); return;
      }
      if (path === '/api/news/admin/articles' && method === 'GET') {
        const content = await readContent();
        json(res, 200, { ok: true, revision: content.revision, articles: sortArticles(content.articles) }); return;
      }
      if (path === '/api/news/admin/upload' && method === 'POST') {
        const type = req.headers['content-type'];
        if (!imageTypes[type]) throw new ApiError(415, '请上传 JPG、PNG 或 WebP 图片。');
        const image = await body(req, 5 * 1024 * 1024, true);
        const signature = type === 'image/png' ? image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : type === 'image/jpeg' ? image[0] === 255 && image[1] === 216 && image[2] === 255
            : image.subarray(0, 4).toString() === 'RIFF' && image.subarray(8, 12).toString() === 'WEBP';
        if (!signature || image.length < 32) throw new ApiError(400, '图片格式无效。');
        await mkdir(uploadsPath, { recursive: true });
        const name = `${randomUUID()}.${imageTypes[type]}`;
        await writeFile(join(uploadsPath, name), image, { flag: 'wx', mode: 0o600 });
        json(res, 201, { ok: true, url: `/api/news/media/${name}` }); return;
      }
      const itemPath = path.match(/^\/api\/news\/admin\/articles\/([a-zA-Z0-9_-]{1,100})$/);
      const restorePath = path.match(/^\/api\/news\/admin\/articles\/([a-zA-Z0-9_-]{1,100})\/restore$/);
      if ((itemPath && method === 'DELETE') || (restorePath && method === 'POST')) {
        const input = await body(req, 2048);
        if (!input || typeof input !== 'object' || Array.isArray(input) || !Number.isSafeInteger(input.version) || input.version < 1) throw new ApiError(400, '新闻版本无效，请重新载入后重试。');
        const restoring = Boolean(restorePath);
        const id = (restoring ? restorePath : itemPath)[1];
        const article = await lock(async () => {
          const content = await readContent(true);
          const previous = content.articles.find((item) => item.id === id);
          if (!previous) throw new ApiError(404, '新闻已不存在。');
          if (input.version !== previous.version) throw new ApiError(409, '这篇新闻已被其他窗口修改。请重新载入后再操作。');
          // A repeated action against the current version keeps its result.
          if (restoring ? !previous.deletedAt : Boolean(previous.deletedAt)) return previous;
          const now = new Date().toISOString();
          const { deletedAt, ...retained } = previous;
          const next = { ...retained, version: previous.version + 1, updatedAt: now, ...(restoring ? { status: 'draft' } : { deletedAt: now }) };
          await saveContent(content, [...content.articles.filter((item) => item.id !== id), next]);
          return next;
        });
        json(res, 200, { ok: true, article }); return;
      }
      if ((path === '/api/news/admin/articles' && method === 'POST') || (itemPath && method === 'PUT')) {
        const input = await body(req, 64 * 1024);
        const clean = articleInput(input);
        const article = await lock(async () => {
          const content = await readContent(true);
          if (input.requestId !== undefined && (typeof input.requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(input.requestId))) throw new ApiError(400, '保存标识无效。');
          const id = itemPath ? itemPath[1] : input.requestId || randomUUID();
          const previous = content.articles.find((item) => item.id === id);
          if (itemPath && !previous) throw new ApiError(404, '新闻已不存在。');
          if (previous?.deletedAt) throw new ApiError(409, '这篇新闻已删除，请先从回收站恢复为草稿。');
          // Reuse an already completed create after a lost network response.
          if (!itemPath && previous) {
            const previousInput = articleInput(previous);
            // Compare both normalized shapes so an omitted optional field cannot
            // hide a value that was present in the completed request.
            const keys = Object.keys({ ...previousInput, ...clean });
            if (keys.every((key) => previousInput[key] === clean[key])) return previous;
            throw new ApiError(409, '这篇新闻已经保存，请从新闻列表重新打开。');
          }
          if (previous && input.version !== previous.version) throw new ApiError(409, '这篇新闻已被其他窗口修改。请重新载入后再保存。');
          if (!previous && content.articles.length >= 1000) throw new ApiError(400, '新闻数量已达上限。');
          const next = { ...clean, id, version: (previous?.version || 0) + 1, updatedAt: new Date().toISOString() };
          await saveContent(content, [...content.articles.filter((item) => item.id !== id), next]);
          return next;
        });
        json(res, itemPath ? 200 : 201, { ok: true, article }); return;
      }
      throw new ApiError(404, '接口不存在。');
    } catch (error) {
      req.resume();
      const known = error instanceof ApiError || error instanceof InquiryError || error instanceof MailError;
      json(res, known ? error.status : 500, { ok: false, message: known ? error.message : '操作暂未完成，请稍后重试。' });
    }
  };
}
