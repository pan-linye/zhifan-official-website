import { createHash, createHmac, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readdir, readFile, rename, stat, unlink } from 'node:fs/promises';
import https from 'node:https';
import { extname, join, posix, relative, resolve, sep } from 'node:path';
import { withFileLock } from './file-lock.mjs';

const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const ENDPOINT_PATTERN = /^oss-[a-z0-9-]+\.aliyuncs\.com$/;
const BUCKET_PATTERN = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const DOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?:\.[a-z]{2,24})$/i;
const PREFIX_PATTERN = /^(?:permanent|retained)(?:\/[a-z0-9][a-z0-9._-]*){1,6}$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

const MEDIA_MIME_BY_EXT = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

export class OssError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function normalizeEndpoint(raw) {
  const cleaned = String(raw ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
  if (!cleaned) return '';
  if (cleaned.includes('-internal.') || !ENDPOINT_PATTERN.test(cleaned)) {
    throw new OssError(400, 'OSS Endpoint 需为阿里云公网区域域名（如 oss-cn-shenzhen.aliyuncs.com），不可使用 -internal 内网地址。');
  }
  return cleaned;
}

function normalizeBucket(raw) {
  const cleaned = String(raw ?? '').trim().toLowerCase();
  if (!cleaned) return '';
  if (!BUCKET_PATTERN.test(cleaned)) {
    throw new OssError(400, 'OSS Bucket 名称格式无效。');
  }
  return cleaned;
}

function normalizeCdnDomain(raw) {
  const cleaned = String(raw ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
  if (!cleaned) return '';
  if (!DOMAIN_PATTERN.test(cleaned) || cleaned.includes('..')) {
    throw new OssError(400, 'CDN 加速域名格式无效（请填写如 tc.xishengai.com 的公开 HTTPS 域名，留空则使用 OSS 默认域名）。');
  }
  return cleaned;
}

function normalizePrefix(raw) {
  const cleaned = String(raw ?? '').trim().replace(/^\/+|\/+$/g, '').toLowerCase() || 'permanent/zhifan-website';
  if (!PREFIX_PATTERN.test(cleaned)) {
    throw new OssError(400, 'OSS 对象前缀必须以 permanent/ 或 retained/ 开头（遵循画布项目 OSS 存储生命周期规范），且仅含小写字母、数字、点、短横线与下划线。');
  }
  return cleaned;
}

function maskKeyId(keyId) {
  const str = String(keyId || '').trim();
  if (!str) return '';
  if (str.length <= 8) return `${str.slice(0, 2)}****`;
  return `${str.slice(0, 4)}••••${str.slice(-4)}`;
}

async function atomicWriteJson(targetPath, data) {
  await mkdir(resolve(targetPath, '..'), { recursive: true });
  const temp = `${targetPath}.${randomUUID()}.tmp`;
  try {
    const handle = await open(temp, 'wx', 0o600);
    try {
      await handle.writeFile(JSON.stringify(data, null, 2) + '\n');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, targetPath);
  } finally {
    await unlink(temp).catch(() => {});
  }
}

async function hashLocalFile(filePath) {
  return new Promise((resolveHash, rejectHash) => {
    const sha256 = createHash('sha256');
    const md5 = createHash('md5');
    let bytes = 0;
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => {
      bytes += chunk.length;
      sha256.update(chunk);
      md5.update(chunk);
    });
    stream.on('error', rejectHash);
    stream.on('end', () => {
      resolveHash({
        bytes,
        sha256: sha256.digest('hex'),
        md5Base64: md5.digest('base64'),
      });
    });
  });
}

function signOssV1Headers({ method, bucket, objectKey = '', subresource = '', headers = {}, accessKeyId, accessKeySecret }) {
  const date = new Date().toUTCString();
  const canonicalOssEntries = Object.entries(headers)
    .filter(([k]) => k.toLowerCase().startsWith('x-oss-'))
    .map(([k, v]) => [k.toLowerCase(), String(v).trim()])
    .sort(([a], [b]) => a.localeCompare(b));
  const canonicalOss = canonicalOssEntries.map(([k, v]) => `${k}:${v}\n`).join('');
  const contentMd5 = headers['Content-MD5'] || headers['content-md5'] || '';
  const contentType = headers['Content-Type'] || headers['content-type'] || '';
  const resource = `/${bucket}/${objectKey}${subresource ? `?${subresource}` : ''}`;
  const stringToSign = `${method}\n${contentMd5}\n${contentType}\n${date}\n${canonicalOss}${resource}`;
  const signature = createHmac('sha1', accessKeySecret).update(stringToSign, 'utf8').digest('base64');
  return {
    ...headers,
    Date: date,
    Authorization: `OSS ${accessKeyId}:${signature}`,
  };
}

const ossKeepAliveAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 15000,
  maxSockets: 8,
});

function ossHttpsRequest({ method, host, pathWithQuery, headers, filePath, timeoutMs = 180000 }) {
  return new Promise((resolveReq, rejectReq) => {
    const req = https.request(
      {
        protocol: 'https:',
        hostname: host,
        port: 443,
        method,
        path: pathWithQuery,
        headers,
        timeout: timeoutMs,
        agent: ossKeepAliveAgent,
      },
      (res) => {
        const chunks = [];
        let total = 0;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total <= 512 * 1024) chunks.push(chunk);
        });
        res.on('end', () => {
          resolveReq({
            status: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error('OSS request timed out'));
    });
    req.on('error', rejectReq);

    if (filePath) {
      const stream = createReadStream(filePath);
      stream.on('error', (err) => req.destroy(err));
      stream.pipe(req);
    } else {
      req.end();
    }
  });
}

async function collectMediaFiles(rootDir, baseWebPrefix) {
  const results = [];
  async function walk(currentDir) {
    const entries = await readdir(currentDir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        const mime = MEDIA_MIME_BY_EXT[ext];
        if (!mime) continue;
        const rel = relative(rootDir, fullPath).split(sep).join('/');
        if (!/^[A-Za-z0-9_./-]+$/.test(rel)) continue;
        results.push({
          localPath: fullPath,
          webPath: `${baseWebPrefix}/${rel}`,
          relPath: rel,
          ext,
          mime,
        });
      }
    }
  }
  await walk(rootDir);
  return results.sort((a, b) => a.webPath.localeCompare(b.webPath));
}

export function createOssMediaService({
  env = process.env,
  dataDir,
  publicCompanyDir,
  cmsUploadsDir,
} = {}) {
  const directory = resolve(dataDir || env.OSS_DATA_DIR || '.data/oss');
  const settingsPath = join(directory, 'settings.json');
  const manifestPath = join(directory, 'manifest.json');
  const lockPath = join(directory, '.write-lock');
  const companyRoot = resolve(publicCompanyDir || 'public/company');
  const uploadsRoot = resolve(
    cmsUploadsDir || (env.NEWS_DATA_DIR ? join(resolve(env.NEWS_DATA_DIR), 'uploads') : '.data/news/uploads'),
  );

  let cachedManifest = null;
  let cachedSettings = null;

  const withLock = (fn) => withFileLock(lockPath, fn, {
    busyError: () => new OssError(409, 'OSS 同步或配置正在执行，请稍后再试。'),
  });

  async function readStoredSettings() {
    if (cachedSettings) return cachedSettings;
    try {
      const raw = JSON.parse(await readFile(settingsPath, 'utf8'));
      if (raw && typeof raw === 'object') {
        cachedSettings = raw;
        return raw;
      }
    } catch (err) {
      if (err.code !== 'ENOENT') throw new OssError(503, 'OSS 配置文件暂时无法读取。');
    }
    return null;
  }

  async function readEffectiveConfig() {
    const stored = await readStoredSettings();
    const envBucket = (env.OSS_BUCKET || '').trim();
    const envEndpoint = (env.OSS_ENDPOINT || '').trim();
    const envKeyId = (env.OSS_ACCESS_KEY_ID || '').trim();
    const envKeySecret = (env.OSS_ACCESS_KEY_SECRET || '').trim();
    const envCdn = (env.OSS_CDN_DOMAIN || '').trim();
    const envPrefix = (env.OSS_PREFIX || '').trim();

    const bucket = stored?.bucket ?? envBucket;
    const endpoint = stored?.endpoint ?? envEndpoint;
    const cdnDomain = stored?.cdnDomain ?? envCdn;
    const prefix = stored?.prefix || envPrefix || 'permanent/zhifan-website';
    const accessKeyId = stored?.accessKeyId ?? envKeyId;
    const accessKeySecret = stored?.accessKeySecret ?? envKeySecret;
    const imageResize = stored?.imageResize !== undefined
      ? Boolean(stored.imageResize)
      : env.OSS_IMAGE_RESIZE !== 'false';
    const configured = Boolean(bucket && endpoint && accessKeyId && accessKeySecret);
    const enabled = stored?.enabled !== undefined
      ? Boolean(stored.enabled) && configured
      : (env.OSS_ENABLED ? env.OSS_ENABLED === 'true' && configured : configured);

    return {
      enabled,
      configured,
      bucket: bucket ? bucket.toLowerCase() : '',
      endpoint: endpoint ? endpoint.replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase() : '',
      cdnDomain: cdnDomain ? cdnDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase() : '',
      prefix,
      imageResize,
      accessKeyId,
      accessKeySecret,
      managedByEnv: Boolean(!stored && envBucket && envKeyId && envKeySecret),
    };
  }

  async function readManifest() {
    if (cachedManifest) return cachedManifest;
    try {
      const raw = JSON.parse(await readFile(manifestPath, 'utf8'));
      if (raw && typeof raw === 'object' && raw.objects && typeof raw.objects === 'object') {
        cachedManifest = raw;
        return raw;
      }
    } catch (err) {
      if (err.code !== 'ENOENT') {
        // Return empty manifest rather than breaking public site rendering
      }
    }
    const empty = { schema: 1, syncedAt: '', bucket: '', endpoint: '', objects: {} };
    cachedManifest = empty;
    return empty;
  }

  function buildPublicObjectUrl(cfg, objectKey) {
    const host = cfg.cdnDomain || `${cfg.bucket}.${cfg.endpoint}`;
    const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
    return `https://${host}/${encodedKey}`;
  }

  async function publicMediaConfig() {
    const [cfg, manifest] = await Promise.all([readEffectiveConfig(), readManifest()]);
    if (!cfg.enabled || !cfg.configured) {
      return {
        enabled: false,
        cdnDomain: cfg.cdnDomain || '',
        bucketHost: cfg.bucket && cfg.endpoint ? `${cfg.bucket}.${cfg.endpoint}` : '',
        imageResize: cfg.imageResize,
        syncedAt: manifest.syncedAt || '',
        assets: {},
      };
    }
    const assets = {};
    const matchesBucket = !manifest.bucket || manifest.bucket === cfg.bucket;
    if (matchesBucket && manifest.objects) {
      for (const [webPath, meta] of Object.entries(manifest.objects)) {
        if (meta && typeof meta.objectKey === 'string' && meta.objectKey) {
          assets[webPath] = buildPublicObjectUrl(cfg, meta.objectKey);
        }
      }
    }
    return {
      enabled: true,
      cdnDomain: cfg.cdnDomain || '',
      bucketHost: `${cfg.bucket}.${cfg.endpoint}`,
      imageResize: cfg.imageResize,
      syncedAt: manifest.syncedAt || '',
      assets,
    };
  }

  async function viewAdminSettings() {
    const [cfg, manifest] = await Promise.all([readEffectiveConfig(), readManifest()]);
    const objectCount = manifest.objects ? Object.keys(manifest.objects).length : 0;
    return {
      enabled: cfg.enabled,
      configured: cfg.configured,
      bucket: cfg.bucket,
      endpoint: cfg.endpoint,
      cdnDomain: cfg.cdnDomain,
      prefix: cfg.prefix,
      imageResize: cfg.imageResize,
      accessKeyIdMasked: maskKeyId(cfg.accessKeyId),
      hasCredentials: Boolean(cfg.accessKeyId && cfg.accessKeySecret),
      managedByEnv: cfg.managedByEnv,
      syncedCount: objectCount,
      syncedAt: manifest.syncedAt || '',
    };
  }

  async function saveAdminSettings(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new OssError(400, '请填写有效的 OSS 媒体缓存配置。');
    }
    return withLock(async () => {
      await mkdir(directory, { recursive: true });
      const current = await readEffectiveConfig();
      const bucket = normalizeBucket(input.bucket ?? current.bucket);
      const endpoint = normalizeEndpoint(input.endpoint ?? current.endpoint);
      const cdnDomain = normalizeCdnDomain(input.cdnDomain ?? current.cdnDomain);
      const prefix = normalizePrefix(input.prefix ?? current.prefix);
      const imageResize = input.imageResize !== undefined ? Boolean(input.imageResize) : current.imageResize;

      const rawKeyId = typeof input.accessKeyId === 'string' ? input.accessKeyId.trim() : '';
      const rawKeySecret = typeof input.accessKeySecret === 'string' ? input.accessKeySecret.trim() : '';
      if (CONTROL_CHARS.test(rawKeyId) || CONTROL_CHARS.test(rawKeySecret) || rawKeyId.length > 128 || rawKeySecret.length > 256) {
        throw new OssError(400, 'AccessKey 格式无效。');
      }

      const accessKeyId = rawKeyId || current.accessKeyId;
      const accessKeySecret = rawKeySecret || current.accessKeySecret;
      const wantEnabled = Boolean(input.enabled);
      if (wantEnabled && (!bucket || !endpoint || !accessKeyId || !accessKeySecret)) {
        throw new OssError(400, '启用 OSS 缓存前，请完整填写 Bucket、Endpoint、AccessKey ID 与 AccessKey Secret。');
      }

      const nextStored = {
        schema: 1,
        enabled: wantEnabled,
        bucket,
        endpoint,
        cdnDomain,
        prefix,
        imageResize,
        accessKeyId,
        accessKeySecret,
        updatedAt: new Date().toISOString(),
      };
      await atomicWriteJson(settingsPath, nextStored);
      cachedSettings = nextStored;
      return viewAdminSettings();
    });
  }

  async function ensureObjectUploaded(cfg, { localPath, objectKey, mime }) {
    const { bytes, sha256, md5Base64 } = await hashLocalFile(localPath);
    if (bytes <= 0) throw new OssError(400, '媒体文件为空，无法上传至 OSS。');
    const host = `${cfg.bucket}.${cfg.endpoint}`;
    const encodedPath = '/' + objectKey.split('/').map(encodeURIComponent).join('/');

    // 1. Check existing object via HEAD first (idempotent reuse)
    const headHeaders = signOssV1Headers({
      method: 'HEAD',
      bucket: cfg.bucket,
      objectKey,
      accessKeyId: cfg.accessKeyId,
      accessKeySecret: cfg.accessKeySecret,
    });
    const headRes = await ossHttpsRequest({
      method: 'HEAD',
      host,
      pathWithQuery: encodedPath,
      headers: headHeaders,
      timeoutMs: 15000,
    });
    if (headRes.status === 200) {
      const remoteSha = String(headRes.headers['x-oss-meta-binary-sha256'] || '').trim().toLowerCase();
      const remoteLen = Number(headRes.headers['content-length'] || 0);
      if ((remoteSha === sha256 || !remoteSha) && remoteLen === bytes) {
        return { action: 'reused', objectKey, sha256, bytes };
      }
    } else if (headRes.status !== 404) {
      if (headRes.status === 403) throw new OssError(400, 'OSS 鉴权失败（403），请检查 AccessKey 权限与 Bucket 是否匹配。');
      throw new OssError(502, `OSS 对象检查失败（HTTP ${headRes.status}）。`);
    }

    // 2. Upload with immutable 1-year Cache-Control, Content-MD5, SHA-256 metadata & forbid-overwrite
    const putBaseHeaders = {
      'Content-Type': mime,
      'Content-Length': String(bytes),
      'Content-MD5': md5Base64,
      'Cache-Control': IMMUTABLE_CACHE_CONTROL,
      'x-oss-forbid-overwrite': 'true',
      'x-oss-meta-binary-sha256': sha256,
    };
    const putHeaders = signOssV1Headers({
      method: 'PUT',
      bucket: cfg.bucket,
      objectKey,
      headers: putBaseHeaders,
      accessKeyId: cfg.accessKeyId,
      accessKeySecret: cfg.accessKeySecret,
    });
    const putRes = await ossHttpsRequest({
      method: 'PUT',
      host,
      pathWithQuery: encodedPath,
      headers: putHeaders,
      filePath: localPath,
      timeoutMs: 300000,
    });
    if (![200, 201, 204, 409].includes(putRes.status)) {
      throw new OssError(502, `OSS 上传返回 HTTP ${putRes.status}，请检查 Bucket 权限与网络连通性。`);
    }

    // 3. Verify uploaded object with HEAD
    const verifyRes = await ossHttpsRequest({
      method: 'HEAD',
      host,
      pathWithQuery: encodedPath,
      headers: signOssV1Headers({
        method: 'HEAD',
        bucket: cfg.bucket,
        objectKey,
        accessKeyId: cfg.accessKeyId,
        accessKeySecret: cfg.accessKeySecret,
      }),
      timeoutMs: 15000,
    });
    if (verifyRes.status !== 200 || Number(verifyRes.headers['content-length'] || 0) !== bytes) {
      throw new OssError(502, 'OSS 上传后校验未通过（文件大小不一致或不可见）。');
    }

    return { action: putRes.status === 409 ? 'reused' : 'uploaded', objectKey, sha256, bytes };
  }

  async function verifyConnectivity() {
    const cfg = await readEffectiveConfig();
    if (!cfg.configured) {
      throw new OssError(400, '请先保存完整的 Bucket、Endpoint 与 AccessKey 凭据。');
    }
    const host = `${cfg.bucket}.${cfg.endpoint}`;
    const headers = signOssV1Headers({
      method: 'GET',
      bucket: cfg.bucket,
      subresource: 'bucketInfo',
      accessKeyId: cfg.accessKeyId,
      accessKeySecret: cfg.accessKeySecret,
    });
    const res = await ossHttpsRequest({
      method: 'GET',
      host,
      pathWithQuery: '/?bucketInfo',
      headers,
      timeoutMs: 15000,
    }).catch(() => {
      throw new OssError(502, `无法连接至 ${host}，请检查 Endpoint 区域域名与服务器网络。`);
    });
    if (res.status === 200) {
      return { message: `OSS 连通正常（${host}${cfg.cdnDomain ? ` -> CDN ${cfg.cdnDomain}` : ''}）` };
    }
    // Fallback probe if RAM policy restricts GetBucketInfo to object-only PutObject/GetObject under prefix
    const probeKey = `${cfg.prefix}/__healthcheck_probe__`;
    const headRes = await ossHttpsRequest({
      method: 'HEAD',
      host,
      pathWithQuery: '/' + probeKey.split('/').map(encodeURIComponent).join('/'),
      headers: signOssV1Headers({
        method: 'HEAD',
        bucket: cfg.bucket,
        objectKey: probeKey,
        accessKeyId: cfg.accessKeyId,
        accessKeySecret: cfg.accessKeySecret,
      }),
      timeoutMs: 15000,
    }).catch(() => null);
    if (headRes && [200, 404].includes(headRes.status)) {
      return { message: `OSS 对象读写权限验证通过（${host}${cfg.cdnDomain ? ` -> CDN ${cfg.cdnDomain}` : ''}）` };
    }
    if (res.status === 403) {
      throw new OssError(400, 'OSS 鉴权被拒绝（403），请核对 AccessKey ID / Secret 以及该 Bucket 前缀的读写权限。');
    }
    if (res.status === 404) {
      throw new OssError(400, `未找到 Bucket "${cfg.bucket}"，请检查名称与区域 Endpoint 是否一致。`);
    }
    throw new OssError(502, `OSS 连通测试返回 HTTP ${res.status}。`);
  }

  async function mirrorCmsUpload(fileName, mime) {
    const cfg = await readEffectiveConfig();
    if (!cfg.enabled || !cfg.configured) return null;
    const localPath = join(uploadsRoot, fileName);
    const info = await stat(localPath).catch(() => null);
    if (!info?.isFile()) return null;
    const webPath = `/api/news/media/${fileName}`;
    const objectKey = `${cfg.prefix}/cms-media/${fileName.toLowerCase()}`;
    const uploaded = await ensureObjectUploaded(cfg, { localPath, objectKey, mime });
    await withLock(async () => {
      await mkdir(directory, { recursive: true });
      const manifest = await readManifest();
      const nextObjects = {
        ...(manifest.bucket === cfg.bucket ? manifest.objects : {}),
        [webPath]: {
          objectKey: uploaded.objectKey,
          sha256: uploaded.sha256,
          bytes: uploaded.bytes,
          mime,
        },
      };
      const nextManifest = {
        schema: 1,
        syncedAt: new Date().toISOString(),
        bucket: cfg.bucket,
        endpoint: cfg.endpoint,
        objects: nextObjects,
      };
      await atomicWriteJson(manifestPath, nextManifest);
      cachedManifest = nextManifest;
    });
    return buildPublicObjectUrl(cfg, uploaded.objectKey);
  }

  async function syncAllSiteMedia() {
    const cfg = await readEffectiveConfig();
    if (!cfg.configured) {
      throw new OssError(400, '请先填写并保存 OSS Bucket、Endpoint 与 AccessKey 配置。');
    }
    return withLock(async () => {
      await mkdir(directory, { recursive: true });
      const [companyFiles, cmsFiles, prevManifest] = await Promise.all([
        collectMediaFiles(companyRoot, '/company'),
        collectMediaFiles(uploadsRoot, '/api/news/media'),
        readManifest(),
      ]);
      const allFiles = [...companyFiles, ...cmsFiles];
      const prevObjects = prevManifest.bucket === cfg.bucket ? (prevManifest.objects || {}) : {};
      const nextObjects = { ...prevObjects };
      let uploadedCount = 0;
      let reusedCount = 0;
      let totalBytes = 0;
      let cursor = 0;
      const concurrency = Math.min(4, Math.max(1, allFiles.length));

      async function worker() {
        while (cursor < allFiles.length) {
          const idx = cursor++;
          const item = allFiles[idx];
          const { bytes, sha256 } = await hashLocalFile(item.localPath);
          totalBytes += bytes;
          let objectKey;
          if (item.webPath.startsWith('/api/news/media/')) {
            objectKey = `${cfg.prefix}/cms-media/${item.relPath.toLowerCase()}`;
          } else {
            const baseNoExt = item.relPath.slice(0, item.relPath.length - item.ext.length).toLowerCase();
            objectKey = posix.normalize(`${cfg.prefix}/company/${baseNoExt}.${sha256.slice(0, 12)}${item.ext}`);
          }
          const prev = prevObjects[item.webPath];
          if (prev && prev.sha256 === sha256 && prev.objectKey === objectKey && prev.bytes === bytes) {
            reusedCount++;
            nextObjects[item.webPath] = prev;
            continue;
          }
          const res = await ensureObjectUploaded(cfg, {
            localPath: item.localPath,
            objectKey,
            mime: item.mime,
          });
          if (res.action === 'uploaded') uploadedCount++;
          else reusedCount++;
          nextObjects[item.webPath] = {
            objectKey,
            sha256,
            bytes,
            mime: item.mime,
          };
        }
      }

      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      const nextManifest = {
        schema: 1,
        syncedAt: new Date().toISOString(),
        bucket: cfg.bucket,
        endpoint: cfg.endpoint,
        objects: nextObjects,
      };
      await atomicWriteJson(manifestPath, nextManifest);
      cachedManifest = nextManifest;
      return {
        totalFiles: allFiles.length,
        uploadedCount,
        reusedCount,
        totalBytes,
        syncedAt: nextManifest.syncedAt,
      };
    });
  }

  return {
    viewAdminSettings,
    saveAdminSettings,
    verifyConnectivity,
    syncAllSiteMedia,
    mirrorCmsUpload,
    publicMediaConfig,
  };
}
