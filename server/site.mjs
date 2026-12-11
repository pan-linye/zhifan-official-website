import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContactHandler } from './contact.mjs';
import { createNewsHandler } from './news.mjs';
import { createSeoHelper } from './seo.mjs';

const root = await realpath(fileURLToPath(new URL('../dist/', import.meta.url))).catch(() => { throw new Error('Build the website with pnpm build before pnpm start.'); });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const news = createNewsHandler();
const contact = createContactHandler();
const seo = createSeoHelper();
function end(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
  res.end(message);
}
async function staticFile(req, res) {
  if (!['GET', 'HEAD'].includes(req.method)) { end(res, 405, 'Method not allowed'); return; }
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { end(res, 400, 'Invalid URL'); return; }
  if (path.includes('\0') || /(?:^|\/)\./.test(path)) { end(res, 404, 'Not found'); return; }
  if (path.startsWith('/api/')) { end(res, 404, 'API not found'); return; }
  let file = resolve(root, `.${path === '/' ? '/index.html' : path}`);
  if (!file.startsWith(root + sep)) { end(res, 403, 'Forbidden'); return; }
  let info;
  try {
    file = await realpath(file);
    if (!file.startsWith(root + sep)) { end(res, 403, 'Forbidden'); return; }
    info = await stat(file);
    if (!info.isFile()) throw new Error();
  } catch {
    if (extname(path) !== '.html' && extname(path) !== '') { end(res, 404, 'Not found'); return; }
    file = resolve(root, 'index.html'); info = await stat(file);
  }
  const isImmutableAsset = path.startsWith('/assets/');
  const isStaticMedia = path.startsWith('/company/') || /^\/(?:favicon|apple-touch-icon)/.test(path);
  const etag = `W/"${info.size.toString(16)}-${Math.trunc(info.mtimeMs).toString(16)}"`;
  const cacheControl = isImmutableAsset
    ? 'public, max-age=31536000, immutable'
    : isStaticMedia
      ? 'public, max-age=2592000'
      : 'no-cache';
  const headers = {
    'Content-Type': types[extname(file)] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': cacheControl,
    'Accept-Ranges': 'bytes',
    ...(isImmutableAsset || isStaticMedia ? { ETag: etag } : {}),
  };
  if (path === '/news-admin.html') {
    headers['X-Robots-Tag'] = 'noindex, nofollow';
    headers['Content-Security-Policy'] = "default-src 'self'; img-src 'self' https: http: data: blob:; media-src 'self' https: http: data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'";
  }
  if (file === resolve(root, 'index.html') && path !== '/news-admin.html') {
    const rawHtml = await readFile(file, 'utf8');
    const rendered = await seo.renderHtmlForRequest(rawHtml, req, path);
    const bodyBuf = Buffer.from(rendered.html, 'utf8');
    res.writeHead(rendered.status, {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': String(bodyBuf.byteLength),
    });
    res.end(req.method === 'HEAD' ? undefined : bodyBuf);
    return;
  }
  let start = 0;
  let endByte = info.size - 1;
  const range = req.headers.range;
  if (!range && (isImmutableAsset || isStaticMedia)) {
    const inm = req.headers['if-none-match'];
    if (typeof inm === 'string' && inm.split(',').map((s) => s.trim()).includes(etag)) {
      res.writeHead(304, headers);
      res.end();
      return;
    }
  }
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) { end(res, 416, 'Invalid range'); return; }
    if (!match[1]) start = Math.max(0, info.size - Number(match[2]));
    else { start = Number(match[1]); if (match[2]) endByte = Math.min(endByte, Number(match[2])); }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(endByte) || start > endByte || start >= info.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }); res.end(); return;
    }
    headers['Content-Range'] = `bytes ${start}-${endByte}/${info.size}`;
  }
  headers['Content-Length'] = String(endByte - start + 1);
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === 'HEAD' || !info.size) { res.end(); return; }
  const stream = createReadStream(file, { start, end: endByte });
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}
const server = createServer((req, res) => {
  void news(req, res, () => { void contact(req, res, () => { seo.middleware(req, res, () => { void staticFile(req, res).catch(() => { if (!res.headersSent) end(res, 500, 'Server error'); else res.destroy(); }); }); }); });
});
server.requestTimeout = 300000;
server.headersTimeout = 15000;
const port = Number(process.env.SITE_PORT || 8788);
const host = process.env.SITE_HOST || '127.0.0.1';
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid SITE_PORT');
server.listen(port, host, () => console.log(`Website listening on http://${host}:${port}`));
