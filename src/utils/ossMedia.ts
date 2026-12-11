import { useSyncExternalStore } from 'react';

export interface SiteMediaCacheConfig {
  enabled: boolean;
  cdnDomain: string;
  bucketHost: string;
  imageResize: boolean;
  syncedAt?: string;
  assets: Record<string, string>;
}

const CACHE_STORAGE_KEY = 'zhifan_media_oss_cache_v1';
const LEGACY_CDN_HOST_KEY = 'app_storage_cdn_domain';

const REMOTE_URL_PATTERN = /^(?:https?:)?\/\//i;
// Recognizes Xisheng/Zhifan OSS buckets (consistent with xscavans-git/frontend/src/utils/ossImage.js)
const KNOWN_OSS_HOST_PATTERN = /\/\/(?:xisheng-ai-szs|xisheng-ai-sz|xisheng-ai)\.oss-[a-z0-9-]+\.aliyuncs\.com/i;
const KNOWN_OSS_HOSTNAME_PATTERN = /^(?:xisheng-ai-szs|xisheng-ai-sz|xisheng-ai)\.oss-[a-z0-9-]+\.aliyuncs\.com$/i;
const LEGACY_OSS_HOST_PATTERN = /\/\/(?:xisheng-ai)\.oss-[a-z0-9-]+\.aliyuncs\.com/i;
const OSS_V1_SIGNATURE_PATTERN = /[?&](?:OSSAccessKeyId|Signature|security-token)=/i;
const OSS_V4_SIGNATURE_PATTERN = /[?&]x-oss-(?:signature|signature-version|credential|security-token|date|expires)=/i;
const OSS_SIGNATURE_PARAM_PATTERN = /[?&](?:OSSAccessKeyId|Expires|Signature|security-token)=[^&#]*/gi;
const OSS_PROCESS_PATTERN = /(?:[?&])x-oss-process=/i;
// Only resize lossy raster formats when display width is known; keep .png/.svg/.ico untouched for lossless sharpness & alpha
const RESIZABLE_RASTER_PATH = /\.(?:jpe?g|webp|avif)$/i;

function normalizeHost(raw: string | undefined | null): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  return str ? str.replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase() : '';
}

function readCachedConfig(): SiteMediaCacheConfig {
  const fallback: SiteMediaCacheConfig = {
    enabled: false,
    cdnDomain: '',
    bucketHost: '',
    imageResize: true,
    assets: {},
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = JSON.parse(window.localStorage.getItem(CACHE_STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const cdnDomain = normalizeHost(raw.cdnDomain) || normalizeHost(window.localStorage.getItem(LEGACY_CDN_HOST_KEY));
      const bucketHost = normalizeHost(raw.bucketHost);
      const assets: Record<string, string> = {};
      if (raw.assets && typeof raw.assets === 'object' && !Array.isArray(raw.assets)) {
        for (const [k, v] of Object.entries(raw.assets)) {
          if (typeof k === 'string' && typeof v === 'string' && v.startsWith('https://')) {
            assets[k] = v;
          }
        }
      }
      return {
        enabled: Boolean(raw.enabled),
        cdnDomain,
        bucketHost,
        imageResize: raw.imageResize !== false,
        syncedAt: typeof raw.syncedAt === 'string' ? raw.syncedAt : '',
        assets,
      };
    }
  } catch { /* Ignore private mode / unavailable storage */ }
  try {
    const legacyCdn = normalizeHost(window.localStorage.getItem(LEGACY_CDN_HOST_KEY));
    if (legacyCdn) return { ...fallback, cdnDomain: legacyCdn };
  } catch { /* Ignore */ }
  return fallback;
}

let currentConfig: SiteMediaCacheConfig = readCachedConfig();
// Track failed OSS/CDN URLs per page session so once an asset falls back to local origin, subsequent mounts skip broken CDN retries
const failedRemoteUrls = new Set<string>();
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((listener) => listener());
}

export function subscribeMediaCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getMediaCacheSnapshot(): SiteMediaCacheConfig {
  return currentConfig;
}

export function useMediaCacheConfig(): SiteMediaCacheConfig {
  return useSyncExternalStore(subscribeMediaCache, getMediaCacheSnapshot, getMediaCacheSnapshot);
}

export function configureSiteMediaCache(next: Partial<SiteMediaCacheConfig> | null | undefined): void {
  if (!next || typeof next !== 'object') return;
  const cdnDomain = normalizeHost(next.cdnDomain);
  const bucketHost = normalizeHost(next.bucketHost);
  const enabled = Boolean(next.enabled);
  const imageResize = next.imageResize !== false;
  const assets: Record<string, string> = {};
  if (enabled && next.assets && typeof next.assets === 'object') {
    for (const [k, v] of Object.entries(next.assets)) {
      if (typeof k === 'string' && typeof v === 'string' && v.startsWith('https://')) {
        assets[k] = v;
      }
    }
  }
  const normalized: SiteMediaCacheConfig = {
    enabled,
    cdnDomain,
    bucketHost,
    imageResize,
    syncedAt: typeof next.syncedAt === 'string' ? next.syncedAt : '',
    assets,
  };
  if (JSON.stringify(normalized) === JSON.stringify(currentConfig)) return;
  currentConfig = normalized;
  try {
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(normalized));
    if (cdnDomain) window.localStorage.setItem(LEGACY_CDN_HOST_KEY, cdnDomain);
    else window.localStorage.removeItem(LEGACY_CDN_HOST_KEY);
  } catch { /* Ignore storage quota errors */ }
  emitChange();
}

export function isOssSignedUrl(url: string): boolean {
  return OSS_V1_SIGNATURE_PATTERN.test(url) || OSS_V4_SIGNATURE_PATTERN.test(url);
}

function stripLegacyOssSignature(raw: string): string {
  const [beforeHash, hash = ''] = raw.split('#', 2);
  let cleaned = beforeHash.replace(OSS_SIGNATURE_PARAM_PATTERN, '');
  if (!cleaned.includes('?') && cleaned.includes('&')) {
    const idx = cleaned.indexOf('&');
    cleaned = `${cleaned.slice(0, idx)}?${cleaned.slice(idx + 1)}`;
  }
  return `${cleaned.replace(/[?&]+$/, '')}${hash ? `#${hash}` : ''}`;
}

function isOwnStorageHost(hostname: string, cfg = currentConfig): boolean {
  const lower = hostname.trim().toLowerCase();
  if (!lower) return false;
  if (cfg.cdnDomain && lower === cfg.cdnDomain) return true;
  if (cfg.bucketHost && lower === cfg.bucketHost) return true;
  return KNOWN_OSS_HOSTNAME_PATTERN.test(lower);
}

/**
 * Rewrites unsigned public Aliyun OSS URLs to the configured CDN domain,
 * matching xscavans-git/frontend/src/utils/ossImage.js semantics.
 */
export function getStorageCdnUrl(url: string, cfg = currentConfig): string {
  const raw = typeof url === 'string' ? url.trim() : '';
  const host = cfg.cdnDomain;
  if (!host || !raw || !REMOTE_URL_PATTERN.test(raw)) return raw;
  if (OSS_V4_SIGNATURE_PATTERN.test(raw)) return raw;

  try {
    const parsed = new URL(raw, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
    if (!isOwnStorageHost(parsed.hostname, cfg) || parsed.hostname.toLowerCase() === host) return raw;
    if (OSS_V1_SIGNATURE_PATTERN.test(raw)) {
      if (!LEGACY_OSS_HOST_PATTERN.test(raw)) return raw;
      return stripLegacyOssSignature(raw).replace(LEGACY_OSS_HOST_PATTERN, `//${host}`);
    }
    if (KNOWN_OSS_HOST_PATTERN.test(raw)) {
      return raw.replace(KNOWN_OSS_HOST_PATTERN, `//${host}`);
    }
    if (cfg.bucketHost && parsed.hostname.toLowerCase() === cfg.bucketHost) {
      return raw.replace(/^(https?:)?\/\/[^/?#]+/i, (_m, proto = 'https:') => `${proto}//${host}`);
    }
  } catch {
    return raw;
  }
  return raw;
}

function appendOssProcess(url: string, processValue: string): string {
  const hashIndex = url.indexOf('#');
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : '';
  return `${base}${base.includes('?') ? '&' : '?'}${processValue}${hash}`;
}

/**
 * Resolves any site image or video URL (local `/company/...`, `/api/news/media/...`,
 * or direct OSS URL) to its OSS/CDN cached URL, with automatic fallback tracking.
 */
export function resolveMediaUrl(
  src: string | undefined,
  options: { width?: number | string; kind?: 'image' | 'video' } = {},
  cfg = currentConfig,
): string | undefined {
  if (!src) return src;
  const trimmed = src.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;

  let resolved = trimmed;
  if (cfg.enabled && !REMOTE_URL_PATTERN.test(trimmed)) {
    const qIdx = trimmed.indexOf('?');
    const cleanPath = qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed;
    const mapped = cfg.assets[cleanPath];
    if (mapped && !failedRemoteUrls.has(mapped)) {
      resolved = mapped;
    }
  } else if (REMOTE_URL_PATTERN.test(trimmed)) {
    const cdnCandidate = getStorageCdnUrl(trimmed, cfg);
    if (!failedRemoteUrls.has(cdnCandidate)) {
      resolved = cdnCandidate;
    }
  }

  // Optional Retina-safe OSS image resize on own OSS/CDN raster images (never videos, SVGs, or lossless PNGs)
  if (
    options.kind !== 'video'
    && cfg.imageResize
    && REMOTE_URL_PATTERN.test(resolved)
    && !isOssSignedUrl(resolved)
    && !OSS_PROCESS_PATTERN.test(resolved)
  ) {
    const numericWidth = Number(options.width);
    if (Number.isFinite(numericWidth) && numericWidth > 0 && numericWidth <= 1600) {
      try {
        const parsed = new URL(resolved);
        if (isOwnStorageHost(parsed.hostname, cfg) && RESIZABLE_RASTER_PATH.test(parsed.pathname)) {
          // Request 2x display width capped at 1920px so Retina/4K displays never lose visual sharpness
          const targetWidth = Math.min(1920, Math.max(320, Math.round(numericWidth * 2)));
          const candidate = appendOssProcess(resolved, `x-oss-process=image/resize,w_${targetWidth},limit_1/format,webp/quality,Q_88`);
          if (!failedRemoteUrls.has(candidate)) {
            return candidate;
          }
        }
      } catch { /* Keep unmodified resolved URL */ }
    }
  }

  return resolved;
}

/**
 * Marks a failed OSS/CDN media URL and returns a safe local or raw fallback URL
 * if one differs from the failed URL (preventing infinite retry loops).
 */
export function markMediaFailedAndGetFallback(failedUrl: string | undefined, originalSrc: string | undefined): string | null {
  if (!failedUrl || !originalSrc) return null;
  if (REMOTE_URL_PATTERN.test(failedUrl)) {
    failedRemoteUrls.add(failedUrl);
    // Also mark base URL without x-oss-process if even the non-processed remote failed
    const stripped = failedUrl.replace(/([?&])x-oss-process=[^&#]*/i, '').replace(/[?&]+$/, '');
    if (OSS_PROCESS_PATTERN.test(failedUrl) && stripped && stripped !== failedUrl && !failedRemoteUrls.has(stripped)) {
      return stripped;
    }
    failedRemoteUrls.add(stripped);
  }
  if (originalSrc !== failedUrl) {
    return originalSrc;
  }
  return null;
}
