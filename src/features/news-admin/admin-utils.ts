export type AdminApi = (path: string, options?: RequestInit) => Promise<any>;

export class AdminApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function broadcastChannelUpdate(channelName: string) {
  if (typeof BroadcastChannel !== 'function') return;
  const channel = new BroadcastChannel(channelName);
  channel.postMessage('updated');
  channel.close();
}

export function parseOrderValue(raw: string, fallback = 10): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(999999, Math.max(0, parsed));
}

async function compressRasterToWebp(file: File, maxDimension = 1920, quality = 0.86): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = bitmap;
    const needsResize = width > maxDimension || height > maxDimension;
    const needsCompress = file.size > 320 * 1024 || file.type !== 'image/webp';
    if (!needsResize && !needsCompress) return file;

    const scale = needsResize ? Math.min(maxDimension / width, maxDimension / height) : 1;
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    if (!blob || (blob.size >= file.size && !needsResize)) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'upload';
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
  } finally {
    bitmap.close();
  }
}

let currentAdminCsrf = '';
export function setAdminCsrf(token?: string) {
  currentAdminCsrf = token || '';
}
export function getAdminCsrf(): string {
  return currentAdminCsrf;
}

export async function validateAndUploadImage(api: AdminApi, file: File): Promise<string> {
  const isSvg = file.type === 'image/svg+xml' || (file.name.toLowerCase().endsWith('.svg') && (!file.type || file.type === 'text/xml'));
  const mime = isSvg ? 'image/svg+xml' : file.type;
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'].includes(mime) || file.size > 10 * 1024 * 1024) {
    throw new Error('请上传 10 MB 以内的 JPG、PNG、WebP 或 SVG 图片。');
  }
  let objectUrl = '';
  try {
    let uploadTarget = file;
    let uploadMime = mime;
    if (isSvg) {
      objectUrl = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml' }));
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('SVG 图片无法解析，请检查文件。'));
        img.src = objectUrl;
      });
    } else {
      uploadTarget = await compressRasterToWebp(file);
      uploadMime = uploadTarget.type;
    }
    const value = await api('upload', { method: 'POST', headers: { 'Content-Type': uploadMime }, body: uploadTarget });
    return value.url as string;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export function validateAndUploadVideo(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<string> {
  const lower = file.name.toLowerCase();
  const mime = file.type === 'video/mp4' || lower.endsWith('.mp4')
    ? 'video/mp4'
    : file.type === 'video/webm' || lower.endsWith('.webm')
      ? 'video/webm'
      : file.type === 'video/quicktime' || lower.endsWith('.mov')
        ? 'video/quicktime'
        : '';
  if (!mime) {
    return Promise.reject(new Error('请上传 MP4、WebM 或 MOV 格式视频。'));
  }
  if (file.size > 200 * 1024 * 1024) {
    return Promise.reject(new Error('视频文件不能超过 200 MB。'));
  }

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/news/admin/upload');
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', mime);
    if (currentAdminCsrf) xhr.setRequestHeader('X-CSRF-Token', currentAdminCsrf);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      let json: { ok?: boolean; url?: string; message?: string } = {};
      try { json = JSON.parse(xhr.responseText); } catch { /* handled below */ }
      if (xhr.status >= 200 && xhr.status < 300 && json.ok && json.url) {
        onProgress?.(100);
        resolve(json.url);
      } else {
        reject(new Error(json.message || '视频上传失败，请重试。'));
      }
    };
    xhr.onerror = () => reject(new Error('网络连接中断，视频上传失败。'));
    xhr.onabort = () => reject(new Error('视频上传已取消。'));
    xhr.send(file);
  });
}

export function inferTeamEnglishRole(role: string, tier: 'executive' | 'lead'): string {
  const text = role.toLowerCase();
  if (text.includes('青少年') || text.includes('科创')) return 'YOUTH AI EDUCATION';
  if (text.includes('培训') || text.includes('实训') || text.includes('教学')) return 'AI FILM TRAINING';
  if (text.includes('软件') || text.includes('开发') || text.includes('工程')) return 'SOFTWARE ENGINEERING';
  if (text.includes('技术') || text.includes('研发')) return 'TECHNOLOGY & R&D';
  if (text.includes('行政') || text.includes('运营') || text.includes('人事')) return 'OPERATIONS & ADMIN';
  if (text.includes('总经理')) return 'GENERAL MANAGER';
  return tier === 'executive' ? 'EXECUTIVE DIRECTOR' : 'CORE LEADERSHIP';
}

export function inferTeamBioSuggestion(role: string, tier: 'executive' | 'lead'): string {
  const text = role.toLowerCase();
  if (text.includes('青少年') || text.includes('科创')) return '青少年 AI 科创课程与实践体系';
  if (text.includes('培训') || text.includes('实训') || text.includes('教学')) return '产教融合与 AI 影视职业实训';
  if (text.includes('软件') || text.includes('开发') || text.includes('工程')) return '自研平台架构与软件系统研发';
  if (text.includes('技术') || text.includes('研发')) return 'AIGC 视听技术体系与模型应用';
  if (text.includes('行政') || text.includes('运营') || text.includes('人事')) return '组织协同、人才保障与综合运营';
  if (text.includes('总经理')) return '公司全面经营管理与多业务协同推进';
  return tier === 'executive' ? '战略规划、产品矩阵与出海产业生态统筹' : '核心业务统筹与跨团队协同推进';
}
