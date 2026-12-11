import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile, rename, open, unlink, readdir, stat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createInquiryStore, InquiryError } from './inquiries.mjs';
import { createMailService, MailError } from './mail.mjs';
import { createOssMediaService, OssError } from './oss.mjs';
import { createClientAddressReader } from './client-address.mjs';
import { withFileLock } from './file-lock.mjs';

const scrypt = promisify(scryptCallback);
const cookieName = 'zhifan_news_session';
const sessionAge = 8 * 60 * 60 * 1000;
const imageTypes = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
const videoTypes = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const mediaTypes = { ...imageTypes, ...videoTypes };
const fields = {
  title: 180, source: 80, category: 40, summary: 800, body: 12000, url: 2000, cover: 2000, video: 2000,
  titleEn: 240, sourceEn: 100, categoryEn: 60, summaryEn: 1000, bodyEn: 16000,
};
const partnerFields = { name: 120, logo: 2000, website: 2000, logoSource: 2000 };
const teamFields = { name: 80, role: 80, englishRole: 80, avatar: 2000, bio: 600 };
const workFields = { title: 160, englishTitle: 200, type: 40, projectStage: 60, description: 1200, image: 2000, video: 2000, platformHref: 2000 };
const validServiceKeys = ['training', 'ai', 'distribution', 'youth', 'marketplace', 'film'];
const idPattern = /^[a-zA-Z0-9_-]{1,100}$/;
const slugPattern = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const partnerMediaPattern = /^\/api\/news\/media\/([a-f0-9-]{36}\.(?:jpg|png|webp|svg))$/;
const videoMediaPattern = /^\/api\/news\/media\/([a-f0-9-]{36}\.(?:mp4|webm|mov))$/;
const allMediaPattern = /^\/api\/news\/media\/([a-f0-9-]{36}\.(?:jpg|png|webp|svg|mp4|webm|mov))$/;
const bundledImagePattern = /^\/company\/(?!.*\.\.)[a-z0-9/_.-]+\.(?:jpg|jpeg|png|webp|svg)$/i;
const bundledVideoPattern = /^\/company\/(?!.*\.\.)[a-z0-9/_.-]+\.(?:mp4|webm|mov)$/i;
const internalHrefPattern = /^\/(?!\/)(?!.*\.\.)[a-zA-Z0-9/_#?=&.-]*$/;
const controlChars = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const loopback = (host) => ['localhost', '127.0.0.1', '[::1]', '::1', '::ffff:127.0.0.1'].includes(host);
const dockerBridgePeer = (host) => typeof host === 'string' && /^(?:(?:::ffff:)?(?:10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+)|f[cd][0-9a-f]{2}:[0-9a-f:]+)$/i.test(host);

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function json(res, status, body, extra = {}) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(JSON.stringify(body));
}
function jsonCached(req, res, tagKey, revision, payload) {
  if (res.destroyed || res.writableEnded) return;
  const serialized = JSON.stringify(payload);
  const hash = createHash('sha1').update(serialized).digest('hex').slice(0, 12);
  const etag = `W/"${tagKey}-${revision}-${hash}"`;
  const ifNoneMatch = req.headers['if-none-match'];
  if (typeof ifNoneMatch === 'string' && ifNoneMatch.split(',').map((s) => s.trim()).includes(etag)) {
    res.writeHead(304, { 'Cache-Control': 'no-cache', ETag: etag, 'X-Content-Type-Options': 'nosniff' });
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache', ETag: etag, 'X-Content-Type-Options': 'nosniff' });
  res.end(serialized);
}
function csvCell(value) {
  const str = String(value ?? '').replace(/\r\n/g, '\n');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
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
function cleanText(raw, maxLength, multiline = false, label = '内容') {
  const text = raw ?? '';
  if (typeof text !== 'string' || text.length > maxLength || controlChars.test(text)) {
    throw new ApiError(400, `请检查${label}长度及特殊字符。`);
  }
  const trimmed = text.trim();
  if (!multiline && /[\r\n]/.test(trimmed)) throw new ApiError(400, `${label}请使用单行文字。`);
  return trimmed;
}
function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
function safeImage(value) {
  if (value === '' || partnerMediaPattern.test(value) || bundledImagePattern.test(value)) return true;
  return safeUrl(value);
}
function safeVideo(value) {
  if (value === '' || videoMediaPattern.test(value) || bundledVideoPattern.test(value)) return true;
  return safeUrl(value);
}
function safeHref(value, allowEmpty = true) {
  if (value === '') return allowEmpty;
  if (internalHrefPattern.test(value)) return true;
  return safeUrl(value);
}
function safeSvgBuffer(buffer) {
  if (buffer.length < 24 || buffer.length > 512 * 1024) return false;
  const text = buffer.toString('utf8');
  if (text.includes('\u0000') || !/<svg[\s>]/i.test(text) || !/(?:<\/svg\s*>|\/>)\s*$/i.test(text.trim())) return false;
  if (/<(?:script|foreignObject|iframe|embed|object|applet|meta|link)\b/i.test(text)) return false;
  if (/\bon[a-z]+\s*=/i.test(text) || /(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i.test(text)) return false;
  return true;
}
function articleInput(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, '请填写新闻信息。');
  const clean = {};
  for (const [key, length] of Object.entries(fields)) {
    clean[key] = cleanText(value[key], length, ['summary', 'body', 'summaryEn', 'bodyEn'].includes(key), '新闻内容');
  }
  const hasLocalContent = Boolean(clean.video || clean.body);
  if (!clean.title || !clean.source || !clean.category || (!hasLocalContent && !safeUrl(clean.url)) || (clean.url && !safeUrl(clean.url)) || !safeImage(clean.cover) || !safeVideo(clean.video)) {
    throw new ApiError(400, '请填写标题、来源、分类，以及有效的原文链接、封面或报道视频。');
  }
  if (typeof value.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.date) || !Number.isFinite(Date.parse(value.date)) || new Date(value.date).toISOString().slice(0, 10) !== value.date) throw new ApiError(400, '请选择有效的新闻日期。');
  if (!['company', 'industry'].includes(value.scope) || !['draft', 'published'].includes(value.status)) throw new ApiError(400, '新闻分组或状态无效。');
  if (value.format && value.format !== 'video') throw new ApiError(400, '内容类型无效。');
  const format = value.format || (clean.video ? 'video' : undefined);
  return { ...clean, date: value.date, scope: value.scope, status: value.status, ...(format ? { format } : {}) };
}
function partnerInput(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, '请填写合作单位信息。');
  const clean = {};
  for (const [key, length] of Object.entries(partnerFields)) {
    clean[key] = cleanText(value[key], length, false, '合作单位信息');
  }
  if (!clean.name || !safeImage(clean.logo) || (clean.website && !safeUrl(clean.website)) || (clean.logoSource && !safeImage(clean.logoSource))) throw new ApiError(400, '请填写单位名称，并检查 Logo、官网和来源链接。');
  if (!Number.isSafeInteger(value.order) || value.order < 0 || value.order > 999999) throw new ApiError(400, '展示顺序无效。');
  if (!['draft', 'published'].includes(value.status)) throw new ApiError(400, '合作单位状态无效。');
  return { ...clean, order: value.order, status: value.status };
}
function teamMemberInput(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, '请填写团队成员信息。');
  const clean = {};
  for (const [key, length] of Object.entries(teamFields)) {
    clean[key] = cleanText(value[key], length, key === 'bio', '团队成员信息');
  }
  const tier = value.tier === undefined ? 'lead' : value.tier;
  if (!['executive', 'lead'].includes(tier)) throw new ApiError(400, '成员展示层级无效。');
  if (!clean.name || !clean.role || !safeImage(clean.avatar)) throw new ApiError(400, '请填写成员姓名与职务，并检查头像路径或链接。');
  if (!Number.isSafeInteger(value.order) || value.order < 0 || value.order > 999999) throw new ApiError(400, '展示顺序无效。');
  if (!['draft', 'published'].includes(value.status)) throw new ApiError(400, '团队成员状态无效。');
  return { ...clean, tier, order: value.order, status: value.status };
}
function workInput(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, '请填写作品信息。');
  const clean = {};
  for (const [key, length] of Object.entries(workFields)) {
    clean[key] = cleanText(value[key], length, key === 'description', '作品信息');
  }
  const category = value.category ?? 'film';
  if (!validServiceKeys.includes(category)) throw new ApiError(400, '作品所属业务分类无效。');
  if (!clean.title || !clean.type || !clean.description) throw new ApiError(400, '请填写作品名称、作品类型与剧情/项目简介。');
  if (!safeImage(clean.image)) throw new ApiError(400, '请检查作品海报图片路径或链接。');
  if (!safeVideo(clean.video)) throw new ApiError(400, '请检查作品视频路径或链接。');
  if (clean.platformHref && !safeUrl(clean.platformHref)) throw new ApiError(400, '请填写以 http:// 或 https:// 开头的外部播放链接。');
  if (typeof value.featured !== 'boolean') throw new ApiError(400, '首页精选标记无效。');
  if (!Number.isSafeInteger(value.order) || value.order < 0 || value.order > 999999) throw new ApiError(400, '展示顺序无效。');
  if (!['draft', 'published'].includes(value.status)) throw new ApiError(400, '作品发布状态无效。');
  return { ...clean, category, featured: value.featured, order: value.order, status: value.status };
}
function siteConfigInput(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, '网站配置格式无效。');
  const rawCompany = value.company;
  if (!rawCompany || typeof rawCompany !== 'object' || Array.isArray(rawCompany)) throw new ApiError(400, '请填写公司基础信息。');
  const company = {
    name: cleanText(rawCompany.name, 120, false, '公司全称'),
    shortName: cleanText(rawCompany.shortName, 60, false, '品牌简称'),
    english: cleanText(rawCompany.english, 80, false, '英文名称'),
    tagline: cleanText(rawCompany.tagline, 120, false, '定位标语'),
    vision: cleanText(rawCompany.vision, 200, false, '企业愿景'),
    location: cleanText(rawCompany.location, 120, false, '所在地区'),
    address: cleanText(rawCompany.address, 240, false, '详细地址'),
    email: cleanText(rawCompany.email, 254, false, '联系邮箱'),
    phone: cleanText(rawCompany.phone, 60, false, '联系电话'),
    wechatQr: cleanText(rawCompany.wechatQr, 2000, false, '微信二维码'),
    wechatLabel: cleanText(rawCompany.wechatLabel, 80, false, '二维码说明'),
    icp: cleanText(rawCompany.icp, 120, false, 'ICP 备案号'),
    publicSecurityFiling: cleanText(rawCompany.publicSecurityFiling, 120, false, '公安备案号'),
    footerMotto: cleanText(rawCompany.footerMotto, 120, false, '页脚标语'),
    summary: cleanText(rawCompany.summary, 2000, true, '公司简介'),
    companyPoster: cleanText(rawCompany.companyPoster, 2000, false, '公司配图'),
    companyPosterAlt: cleanText(rawCompany.companyPosterAlt, 160, false, '配图描述'),
    companyPosterCaption: cleanText(rawCompany.companyPosterCaption, 160, false, '配图图注'),
    companyVideo: cleanText(rawCompany.companyVideo, 2000, false, '介绍视频'),
  };
  if (!company.name || !company.shortName || !company.english || !company.tagline || !company.vision || !company.location || !company.summary) {
    throw new ApiError(400, '公司名称、简称、英文名、标语、愿景、所在地与简介不能为空。');
  }
  if (company.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(company.email)) throw new ApiError(400, '请填写有效的联系邮箱。');
  if (!safeImage(company.wechatQr) || !safeImage(company.companyPoster)) throw new ApiError(400, '请检查二维码或公司配图链接。');
  if (!safeVideo(company.companyVideo)) throw new ApiError(400, '请检查公司介绍视频路径或链接。');

  if (!Array.isArray(value.heroCopy) || value.heroCopy.length < 1 || value.heroCopy.length > 5) throw new ApiError(400, '首页轮播文案数量需为 1—5 组。');
  const heroCopy = value.heroCopy.map((item) => {
    if (!item || typeof item !== 'object') throw new ApiError(400, '首页轮播文案格式无效。');
    const slide = {
      eyebrow: cleanText(item.eyebrow, 100, false, '轮播副标'),
      title: cleanText(item.title, 120, false, '轮播标题'),
      description: cleanText(item.description, 400, true, '轮播描述'),
      href: cleanText(item.href, 2000, false, '轮播跳转链接'),
      label: cleanText(item.label, 40, false, '轮播按钮文字'),
      video: cleanText(item.video, 2000, false, '轮播背景视频'),
      poster: cleanText(item.poster, 2000, false, '轮播首帧海报'),
      filmTitle: cleanText(item.filmTitle, 80, false, '影片标题'),
      filmEnglish: cleanText(item.filmEnglish, 120, false, '影片英文名'),
    };
    if (!slide.title || !slide.label || !safeHref(slide.href, false) || !safeVideo(slide.video) || !safeImage(slide.poster)) {
      throw new ApiError(400, '请完善首页轮播标题、按钮文字、跳转链接及有效的视频/海报。');
    }
    return slide;
  });

  if (!Array.isArray(value.statistics) || value.statistics.length < 1 || value.statistics.length > 6) throw new ApiError(400, '首页统计指标数量需为 1—6 项。');
  const statistics = value.statistics.map((item) => {
    if (!item || typeof item !== 'object') throw new ApiError(400, '统计指标格式无效。');
    const num = Number(item.value);
    if (!Number.isSafeInteger(num) || num < 0 || num > 999999) throw new ApiError(400, '统计指标数值需为非负整数。');
    const unit = cleanText(item.unit, 16, false, '统计单位');
    const label = cleanText(item.label, 40, false, '统计名称');
    if (!label) throw new ApiError(400, '请填写统计指标名称。');
    return { value: num, unit, label };
  });

  if (!Array.isArray(value.platforms) || value.platforms.length < 1 || value.platforms.length > 20) throw new ApiError(400, '技术平台数量需为 1—20 项。');
  const seenPlatforms = new Set();
  const platforms = value.platforms.map((item) => {
    if (!item || typeof item !== 'object') throw new ApiError(400, '技术平台格式无效。');
    const id = cleanText(item.id, 60, false, '平台标识');
    if (!idPattern.test(id) || seenPlatforms.has(id)) throw new ApiError(400, '技术平台标识无效或重复。');
    seenPlatforms.add(id);
    const title = cleanText(item.title, 80, false, '平台名称');
    const chapterLabel = cleanText(item.chapterLabel || item.title, 40, false, '平台简称');
    const english = cleanText(item.english, 60, false, '平台英文');
    const description = cleanText(item.description, 400, true, '平台简介');
    const href = cleanText(item.href, 2000, false, '平台访问链接');
    const entryLabel = cleanText(item.entryLabel, 40, false, '平台入口按钮');
    const parentId = cleanText(item.parentId, 60, false, '父平台标识');
    if (!title || !description || !safeHref(href, true) || (parentId && !idPattern.test(parentId))) {
      throw new ApiError(400, `请检查“${title || id}”的名称、简介或访问链接。`);
    }
    if (!Array.isArray(item.features) || item.features.length > 10) throw new ApiError(400, '平台功能标签最多 10 项。');
    const features = item.features.map((feat) => cleanText(feat, 60, false, '平台功能标签')).filter(Boolean);
    return { id, title, chapterLabel: chapterLabel || title, english, description, href, entryLabel, features, parentId };
  });

  if (!Array.isArray(value.cooperationChannels) || value.cooperationChannels.length < 1 || value.cooperationChannels.length > 8) {
    throw new ApiError(400, '合作通道数量需为 1—8 项。');
  }
  const seenChannels = new Set();
  const cooperationChannels = value.cooperationChannels.map((item) => {
    if (!item || typeof item !== 'object') throw new ApiError(400, '合作通道格式无效。');
    const id = cleanText(item.id, 60, false, '合作通道标识');
    if (!idPattern.test(id) || seenChannels.has(id)) throw new ApiError(400, '合作通道标识无效或重复。');
    seenChannels.add(id);
    const title = cleanText(item.title, 60, false, '合作通道标题');
    const description = cleanText(item.description, 300, true, '合作通道说明');
    if (!title || !Array.isArray(item.items) || item.items.length > 10) throw new ApiError(400, '请检查合作通道标题与细项。');
    const items = item.items.map((sub) => cleanText(sub, 40, false, '合作细项')).filter(Boolean);
    return { id, title, description, items };
  });

  const rawAlliance = value.alliance;
  if (!rawAlliance || typeof rawAlliance !== 'object' || Array.isArray(rawAlliance)) throw new ApiError(400, '请填写产业联盟信息。');
  if (!Array.isArray(rawAlliance.directions) || rawAlliance.directions.length < 1 || rawAlliance.directions.length > 8) throw new ApiError(400, '联盟方向需为 1—8 项。');
  if (!Array.isArray(rawAlliance.principles) || rawAlliance.principles.length > 10) throw new ApiError(400, '联盟原则最多 10 项。');
  const alliance = {
    name: cleanText(rawAlliance.name, 80, false, '联盟名称'),
    description: cleanText(rawAlliance.description, 600, true, '联盟简介'),
    established: cleanText(rawAlliance.established, 80, false, '联盟成立信息'),
    foundingMembers: cleanText(rawAlliance.foundingMembers, 80, false, '创始成员信息'),
    image: cleanText(rawAlliance.image, 2000, false, '联盟配图'),
    directions: rawAlliance.directions.map((dir) => {
      if (!dir || typeof dir !== 'object') throw new ApiError(400, '联盟方向格式无效。');
      const title = cleanText(dir.title, 40, false, '联盟方向名称');
      const description = cleanText(dir.description, 160, false, '联盟方向说明');
      if (!title) throw new ApiError(400, '请填写联盟方向名称。');
      return { title, description };
    }),
    principles: rawAlliance.principles.map((p) => cleanText(p, 30, false, '联盟原则')).filter(Boolean),
  };
  if (!alliance.name || !alliance.description || !safeImage(alliance.image)) throw new ApiError(400, '请检查产业联盟名称、简介与配图。');

  const rawMilestonesSection = value.milestonesSection || {};
  const milestonesSection = {
    title: cleanText(rawMilestonesSection.title || '一起拓展创作的边界', 80, false, '发展历程标题'),
    lead: cleanText(rawMilestonesSection.lead, 300, true, '发展历程导语'),
    networkTitle: cleanText(rawMilestonesSection.networkTitle || '以海南为总部，连接全国资源', 80, false, '协作网络标题'),
    networkLead: cleanText(rawMilestonesSection.networkLead, 300, true, '协作网络导语'),
  };

  if (!Array.isArray(value.milestones) || value.milestones.length > 100) throw new ApiError(400, '发展节点数量无效。');
  const seenMilestones = new Set();
  const milestones = value.milestones.map((item, idx) => {
    if (!item || typeof item !== 'object') throw new ApiError(400, '发展节点格式无效。');
    const id = cleanText(item.id || `milestone-${idx + 1}`, 80, false, '节点标识');
    if (!idPattern.test(id) || seenMilestones.has(id)) throw new ApiError(400, '发展节点标识无效或重复。');
    seenMilestones.add(id);
    const date = cleanText(item.date, 30, false, '节点时间值');
    const label = cleanText(item.label || date.replaceAll('-', '.'), 30, false, '节点展示时间');
    const title = cleanText(item.title, 120, false, '节点标题');
    const description = cleanText(item.description, 800, true, '节点详情');
    const linkLabel = cleanText(item.linkLabel, 40, false, '节点跳转文案');
    const linkHref = cleanText(item.linkHref, 2000, false, '节点跳转链接');
    if (!date || !label || !title || !description || !safeHref(linkHref, true)) throw new ApiError(400, '请完善发展节点的时间、标题、详情及有效链接。');
    return { id, date, label, title, description, linkLabel, linkHref };
  });

  if (!Array.isArray(value.network) || value.network.length > 50) throw new ApiError(400, '协作网络节点数量无效。');
  const seenNodes = new Set();
  const network = value.network.map((item, idx) => {
    if (!item || typeof item !== 'object') throw new ApiError(400, '协作网络节点格式无效。');
    const id = cleanText(item.id || `node-${idx + 1}`, 80, false, '区域节点标识');
    if (!idPattern.test(id) || seenNodes.has(id)) throw new ApiError(400, '区域节点标识无效或重复。');
    seenNodes.add(id);
    const region = cleanText(item.region, 40, false, '区域名称');
    const locations = cleanText(item.locations, 120, false, '覆盖城市');
    const focus = cleanText(item.focus, 120, false, '区域定位');
    if (!region || !locations) throw new ApiError(400, '请完善协作网络节点的区域名称与覆盖城市。');
    return { id, region, locations, focus };
  });

  const rawTeamSection = value.teamSection || {};
  if (rawTeamSection.pillars !== undefined && (!Array.isArray(rawTeamSection.pillars) || rawTeamSection.pillars.length > 8)) {
    throw new ApiError(400, '团队协同方向最多 8 项。');
  }
  const teamSection = {
    eyebrow: cleanText(rawTeamSection.eyebrow || 'CORE LEADERSHIP & TEAM', 80, false, '团队英文眉标'),
    title: cleanText(rawTeamSection.title || '核心团队', 60, false, '团队板块标题'),
    lead: cleanText(rawTeamSection.lead, 400, true, '团队板块导语'),
    pillarsHeading: cleanText(rawTeamSection.pillarsHeading || '跨领域协同，让技术与创作彼此成就', 100, false, '协同方向标题'),
    ctaText: cleanText(rawTeamSection.ctaText, 200, false, '底部合作引导语'),
    pillars: (rawTeamSection.pillars || []).map((pillar, idx) => {
      if (!pillar || typeof pillar !== 'object') throw new ApiError(400, '协同方向格式无效。');
      const code = cleanText(pillar.code || String(idx + 1).padStart(2, '0'), 10, false, '方向编号');
      const english = cleanText(pillar.english, 60, false, '方向英文');
      const title = cleanText(pillar.title, 60, false, '方向标题');
      const description = cleanText(pillar.description, 300, true, '方向说明');
      if (!title) throw new ApiError(400, '请填写协同方向标题。');
      return { code, english, title, description };
    }),
  };

  let services;
  if (Array.isArray(value.services) && value.services.length > 0) {
    if (value.services.length > 12) throw new ApiError(400, '业务板块数量无效。');
    const seenServices = new Set();
    services = value.services.map((svc) => {
      if (!svc || typeof svc !== 'object') throw new ApiError(400, '业务板块格式无效。');
      const id = cleanText(svc.id, 40, false, '业务标识');
      if (!validServiceKeys.includes(id) || seenServices.has(id)) throw new ApiError(400, '业务标识无效或重复。');
      seenServices.add(id);
      const title = cleanText(svc.title, 80, false, '业务标题');
      const shortTitle = cleanText(svc.shortTitle || svc.title, 40, false, '业务简称');
      const english = cleanText(svc.english, 80, false, '业务英文');
      const href = cleanText(svc.href || `/services/${id}.html`, 200, false, '业务路径');
      const description = cleanText(svc.description, 400, true, '业务简介');
      const parentId = cleanText(svc.parentId, 40, false, '父业务标识');
      if (!title || !description || !safeHref(href, false) || (parentId && !validServiceKeys.includes(parentId))) {
        throw new ApiError(400, `请检查业务“${title || id}”的名称、简介或路径。`);
      }
      if (!Array.isArray(svc.items) || svc.items.length > 10 || !Array.isArray(svc.details) || svc.details.length > 10) {
        throw new ApiError(400, '业务子标签与亮点列表最多各 10 项。');
      }
      const items = svc.items.map((sub) => cleanText(sub, 40, false, '业务子项')).filter(Boolean);
      const details = svc.details.map((det) => cleanText(det, 300, true, '业务亮点')).filter(Boolean);
      return { id, title, shortTitle, english, href, items, description, details, ...(parentId ? { parentId } : {}) };
    });
  }

  return { company, heroCopy, statistics, ...(services ? { services } : {}), platforms, cooperationChannels, alliance, milestonesSection, milestones, network, teamSection };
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
function sortPartners(partners) {
  return [...partners].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id));
}
function sortTeam(members) {
  return [...members].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id));
}
function sortWorks(works) {
  return [...works].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'zh-CN') || a.id.localeCompare(b.id));
}
function reorderItems(items, ids) {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 1000 || ids.some((id) => typeof id !== 'string' || !idPattern.test(id))) {
    throw new ApiError(400, '排序列表格式无效。');
  }
  const byId = new Map(items.map((item) => [item.id, item]));
  const seen = new Set();
  const ordered = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const found = byId.get(id);
    if (found) ordered.push(found);
  }
  for (const item of items) {
    if (!seen.has(item.id)) ordered.push(item);
  }
  const now = new Date().toISOString();
  return ordered.map((item, index) => {
    const nextOrder = (index + 1) * 10;
    if (item.order === nextOrder) return item;
    return { ...item, order: nextOrder, version: item.version + 1, updatedAt: now };
  });
}

/** File-backed CMS service. Runtime content is separate from the source seed. */
export function createNewsHandler({ env = process.env, dataDir, partnerDataDir, teamDataDir, worksDataDir, siteDataDir, contactDataDir, mailDataDir, ossDataDir, publicCompanyDir, mailService, ossService } = {}) {
  const directory = resolve(dataDir || env.NEWS_DATA_DIR || '.data/news');
  const partnerDirectory = resolve(partnerDataDir || env.PARTNERS_DATA_DIR || '.data/partners');
  const teamDirectory = resolve(teamDataDir || env.TEAM_DATA_DIR || '.data/team');
  const worksDirectory = resolve(worksDataDir || env.WORKS_DATA_DIR || '.data/works');
  const siteDirectory = resolve(siteDataDir || env.SITE_DATA_DIR || '.data/site');
  const contentPath = join(directory, 'articles.json');
  const initializedPath = join(directory, '.initialized');
  const authPath = join(directory, 'auth.json');
  const uploadsPath = join(directory, 'uploads');
  const partnerContentPath = join(partnerDirectory, 'partners.json');
  const partnerInitializedPath = join(partnerDirectory, '.initialized');
  const teamContentPath = join(teamDirectory, 'members.json');
  const teamInitializedPath = join(teamDirectory, '.initialized');
  const worksContentPath = join(worksDirectory, 'works.json');
  const worksInitializedPath = join(worksDirectory, '.initialized');
  const siteContentPath = join(siteDirectory, 'config.json');
  const siteInitializedPath = join(siteDirectory, '.initialized');
  const inquiries = createInquiryStore({ env, dataDir: contactDataDir });
  const mail = mailService || createMailService({ env, dataDir: mailDataDir });
  const oss = ossService || createOssMediaService({ env, dataDir: ossDataDir, publicCompanyDir, cmsUploadsDir: uploadsPath });
  const sessions = new Map();
  const attempts = new Map();
  const clientAddress = createClientAddressReader(env);
  const allowDockerLocalSetup = env.ALLOW_DOCKER_LOCAL_SETUP === 'true';
  const orphanGraceMs = Number.isFinite(Number(env.MEDIA_ORPHAN_GRACE_MS)) ? Math.max(0, Number(env.MEDIA_ORPHAN_GRACE_MS)) : 30 * 60 * 1000;
  const localPeer = (host) => loopback(host) || (allowDockerLocalSetup && dockerBridgePeer(host));
  const allowed = new Set((env.NEWS_ALLOWED_ORIGINS || '').split(',').map((item) => item.trim()).filter(Boolean));

  function requestOrigin(req, localOnly = false) {
    try {
      const value = req.headers.origin;
      if (typeof value !== 'string') throw new Error();
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value || url.host !== req.headers.host) throw new Error();
      if (localOnly) {
        if (!loopback(url.hostname) || !localPeer(req.socket.remoteAddress) || req.headers.forwarded || req.headers['x-forwarded-for'] || req.headers['x-forwarded-host']) throw new Error();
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
  function issueSession(req, res, extraBody = {}) {
    for (const [key, value] of sessions) if (value.expires <= Date.now()) sessions.delete(key);
    if (sessions.size >= 20) sessions.delete(sessions.keys().next().value);
    const token = randomBytes(32).toString('hex');
    const csrf = randomBytes(32).toString('hex');
    sessions.set(digest(token), { csrf, expires: Date.now() + sessionAge });
    json(res, 200, { ok: true, authenticated: true, csrf, passwordManagedByEnv: Boolean(env.NEWS_ADMIN_PASSWORD_HASH), ...extraBody }, { 'Set-Cookie': cookie(token, req) });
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
  async function rotateBackups(backupsDir, previous) {
    await mkdir(backupsDir, { recursive: true });
    await atomicWrite(join(backupsDir, `${String(previous.revision).padStart(8, '0')}-${randomUUID()}.json`), previous);
    const files = (await readdir(backupsDir).catch(() => [])).filter((name) => /^\d{8}-[a-f0-9-]+\.json$/.test(name)).sort();
    await Promise.all(files.slice(0, Math.max(0, files.length - 20)).map((name) => unlink(join(backupsDir, name)).catch(() => {})));
  }
  async function ensureMarker(markerPath, label) {
    let handle;
    try {
      handle = await open(markerPath, 'wx', 0o600);
      await handle.writeFile(JSON.stringify({ schema: 1, initializedAt: new Date().toISOString() }) + '\n');
      await handle.sync();
    } catch (error) {
      if (error.code !== 'EEXIST') throw new ApiError(503, `${label}存储状态暂时无法记录，请检查内容存储。`);
    } finally { if (handle) await handle.close(); }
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
  async function readContent(alreadyLocked = false) {
    const stored = await readStoredContent();
    if (stored) { await ensureMarker(initializedPath, '新闻'); return stored; }
    const initialize = async () => {
      const latest = await readStoredContent();
      if (latest) { await ensureMarker(initializedPath, '新闻'); return latest; }
      await mkdir(directory, { recursive: true });
      const names = await readdir(directory);
      if (names.some((name) => name === '.initialized' || name === 'backups' || name.startsWith('articles.json'))) {
        throw new ApiError(503, '新闻数据文件缺失，已停止展示。请从已核对的备份恢复内容存储。');
      }
      const seed = JSON.parse(await readFile(new URL('../content/news.seed.json', import.meta.url), 'utf8'));
      const content = { schema: 1, revision: 0, articles: seed.map((item) => ({ ...item, cover: item.cover || '', status: 'published', version: 1, updatedAt: `${item.date}T00:00:00.000Z` })) };
      await ensureMarker(initializedPath, '新闻');
      await atomicWrite(contentPath, content);
      return content;
    };
    await mkdir(directory, { recursive: true });
    return alreadyLocked ? initialize() : lock(initialize);
  }
  async function saveContent(previous, articles) {
    await rotateBackups(join(directory, 'backups'), previous);
    const next = { schema: 1, revision: previous.revision + 1, articles: sortArticles(articles) };
    await atomicWrite(contentPath, next);
    return next;
  }

  const partnerLock = (action) => withFileLock(join(partnerDirectory, '.write-lock'), action, {
    busyError: () => new ApiError(409, '合作单位暂时无法保存，请稍后重试；如持续出现，请检查内容存储。'),
  });
  async function readStoredPartners() {
    try {
      const raw = await readFile(partnerContentPath, 'utf8');
      const value = JSON.parse(raw);
      if (value.schema !== 1 || !Number.isInteger(value.revision) || !Array.isArray(value.partners) || value.partners.length > 1000) throw new Error('Invalid partners');
      for (const item of value.partners) {
        partnerInput(item);
        if (!idPattern.test(item.id) || !Number.isInteger(item.version) || typeof item.updatedAt !== 'string') throw new Error('Invalid partner');
      }
      return value;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new ApiError(503, '合作单位数据暂时无法读取，请检查内容存储。');
    }
  }
  async function readPartners(alreadyLocked = false) {
    const stored = await readStoredPartners();
    if (stored) { await ensureMarker(partnerInitializedPath, '合作单位'); return stored; }
    const initialize = async () => {
      const latest = await readStoredPartners();
      if (latest) { await ensureMarker(partnerInitializedPath, '合作单位'); return latest; }
      await mkdir(partnerDirectory, { recursive: true });
      const names = await readdir(partnerDirectory);
      if (names.some((name) => name === '.initialized' || name === 'backups' || name.startsWith('partners.json'))) {
        throw new ApiError(503, '合作单位数据文件缺失，已停止展示。请从已核对的备份恢复内容存储。');
      }
      const seed = JSON.parse(await readFile(new URL('../content/partners.seed.json', import.meta.url), 'utf8'));
      const content = { schema: 1, revision: 0, partners: seed.map((item) => ({ ...item, version: 1, updatedAt: new Date().toISOString() })) };
      await ensureMarker(partnerInitializedPath, '合作单位');
      await atomicWrite(partnerContentPath, content);
      return content;
    };
    await mkdir(partnerDirectory, { recursive: true });
    return alreadyLocked ? initialize() : partnerLock(initialize);
  }
  async function savePartners(previous, partners) {
    await rotateBackups(join(partnerDirectory, 'backups'), previous);
    const next = { schema: 1, revision: previous.revision + 1, partners: sortPartners(partners) };
    await atomicWrite(partnerContentPath, next);
    return next;
  }

  const teamLock = (action) => withFileLock(join(teamDirectory, '.write-lock'), action, {
    busyError: () => new ApiError(409, '核心团队暂时无法保存，请稍后重试；如持续出现，请检查内容存储。'),
  });
  async function readStoredTeam() {
    try {
      const raw = await readFile(teamContentPath, 'utf8');
      const value = JSON.parse(raw);
      if (value.schema !== 1 || !Number.isInteger(value.revision) || !Array.isArray(value.members) || value.members.length > 1000) throw new Error('Invalid team');
      const normalized = value.members.map((item) => {
        const clean = teamMemberInput(item);
        if (!idPattern.test(item.id) || !Number.isInteger(item.version) || typeof item.updatedAt !== 'string') throw new Error('Invalid team member');
        return { ...clean, id: item.id, version: item.version, updatedAt: item.updatedAt };
      });
      return { ...value, members: normalized };
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new ApiError(503, '核心团队数据暂时无法读取，请检查内容存储。');
    }
  }
  async function readTeam(alreadyLocked = false) {
    const stored = await readStoredTeam();
    if (stored) { await ensureMarker(teamInitializedPath, '核心团队'); return stored; }
    const initialize = async () => {
      const latest = await readStoredTeam();
      if (latest) { await ensureMarker(teamInitializedPath, '核心团队'); return latest; }
      await mkdir(teamDirectory, { recursive: true });
      const names = await readdir(teamDirectory);
      if (names.some((name) => name === '.initialized' || name === 'backups' || name.startsWith('members.json'))) {
        throw new ApiError(503, '核心团队数据文件缺失，已停止展示。请从已核对的备份恢复内容存储。');
      }
      const seed = JSON.parse(await readFile(new URL('../content/team.seed.json', import.meta.url), 'utf8'));
      const content = { schema: 1, revision: 0, members: seed.map((item) => ({ ...teamMemberInput(item), id: item.id, version: 1, updatedAt: new Date().toISOString() })) };
      await ensureMarker(teamInitializedPath, '核心团队');
      await atomicWrite(teamContentPath, content);
      return content;
    };
    await mkdir(teamDirectory, { recursive: true });
    return alreadyLocked ? initialize() : teamLock(initialize);
  }
  async function saveTeam(previous, members) {
    await rotateBackups(join(teamDirectory, 'backups'), previous);
    const next = { schema: 1, revision: previous.revision + 1, members: sortTeam(members) };
    await atomicWrite(teamContentPath, next);
    return next;
  }

  const worksLock = (action) => withFileLock(join(worksDirectory, '.write-lock'), action, {
    busyError: () => new ApiError(409, '代表作品暂时无法保存，请稍后重试；如持续出现，请检查内容存储。'),
  });
  async function readStoredWorks() {
    try {
      const raw = await readFile(worksContentPath, 'utf8');
      const value = JSON.parse(raw);
      if (value.schema !== 1 || !Number.isInteger(value.revision) || !Array.isArray(value.works) || value.works.length > 1000) throw new Error('Invalid works');
      const normalized = value.works.map((item) => {
        const clean = workInput(item);
        if (!idPattern.test(item.id) || !Number.isInteger(item.version) || typeof item.updatedAt !== 'string') throw new Error('Invalid work');
        return { ...clean, id: item.id, version: item.version, updatedAt: item.updatedAt };
      });
      return { ...value, works: normalized };
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new ApiError(503, '代表作品数据暂时无法读取，请检查内容存储。');
    }
  }
  async function readWorks(alreadyLocked = false) {
    const stored = await readStoredWorks();
    if (stored) { await ensureMarker(worksInitializedPath, '代表作品'); return stored; }
    const initialize = async () => {
      const latest = await readStoredWorks();
      if (latest) { await ensureMarker(worksInitializedPath, '代表作品'); return latest; }
      await mkdir(worksDirectory, { recursive: true });
      const names = await readdir(worksDirectory);
      if (names.some((name) => name === '.initialized' || name === 'backups' || name.startsWith('works.json'))) {
        throw new ApiError(503, '代表作品数据文件缺失，已停止展示。请从已核对的备份恢复内容存储。');
      }
      const seed = JSON.parse(await readFile(new URL('../content/works.seed.json', import.meta.url), 'utf8'));
      const content = { schema: 1, revision: 0, works: seed.map((item) => ({ ...workInput(item), id: item.id, version: 1, updatedAt: new Date().toISOString() })) };
      await ensureMarker(worksInitializedPath, '代表作品');
      await atomicWrite(worksContentPath, content);
      return content;
    };
    await mkdir(worksDirectory, { recursive: true });
    return alreadyLocked ? initialize() : worksLock(initialize);
  }
  async function saveWorks(previous, works) {
    await rotateBackups(join(worksDirectory, 'backups'), previous);
    const next = { schema: 1, revision: previous.revision + 1, works: sortWorks(works) };
    await atomicWrite(worksContentPath, next);
    return next;
  }

  const siteLock = (action) => withFileLock(join(siteDirectory, '.write-lock'), action, {
    busyError: () => new ApiError(409, '网站设置暂时无法保存，请稍后重试；如持续出现，请检查内容存储。'),
  });
  async function readStoredSite() {
    try {
      const raw = await readFile(siteContentPath, 'utf8');
      const value = JSON.parse(raw);
      if (value.schema !== 1 || !Number.isInteger(value.revision) || !Number.isInteger(value.version) || typeof value.updatedAt !== 'string') throw new Error('Invalid site meta');
      const site = siteConfigInput(value.site);
      return { schema: 1, revision: value.revision, version: value.version, updatedAt: value.updatedAt, site };
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new ApiError(503, '网站设置数据暂时无法读取，请检查内容存储。');
    }
  }
  async function readSite(alreadyLocked = false) {
    const stored = await readStoredSite();
    if (stored) { await ensureMarker(siteInitializedPath, '网站设置'); return stored; }
    const initialize = async () => {
      const latest = await readStoredSite();
      if (latest) { await ensureMarker(siteInitializedPath, '网站设置'); return latest; }
      await mkdir(siteDirectory, { recursive: true });
      const names = await readdir(siteDirectory);
      if (names.some((name) => name === '.initialized' || name === 'backups' || name.startsWith('config.json'))) {
        throw new ApiError(503, '网站设置文件缺失，请从已核对的备份恢复内容存储。');
      }
      const seed = JSON.parse(await readFile(new URL('../content/site.seed.json', import.meta.url), 'utf8'));
      const content = { schema: 1, revision: 0, version: 1, updatedAt: new Date().toISOString(), site: siteConfigInput(seed) };
      await ensureMarker(siteInitializedPath, '网站设置');
      await atomicWrite(siteContentPath, content);
      return content;
    };
    await mkdir(siteDirectory, { recursive: true });
    return alreadyLocked ? initialize() : siteLock(initialize);
  }
  async function saveSite(previous, nextSite) {
    await rotateBackups(join(siteDirectory, 'backups'), previous);
    const next = { schema: 1, revision: previous.revision + 1, version: previous.version + 1, updatedAt: new Date().toISOString(), site: nextSite };
    await atomicWrite(siteContentPath, next);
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
    if (value.count + value.pending >= 8 || (!attempts.has(ip) && attempts.size >= 500)) throw new ApiError(429, '密码验证尝试过多，请 15 分钟后重试。');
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
    if (!['/api/news', '/api/partners', '/api/team', '/api/works', '/api/site'].includes(path) && !path.startsWith('/api/news/')) {
      if (next) next(); else json(res, 404, { ok: false, message: '接口不存在。' });
      return;
    }
    try {
      const method = req.method;
      if (path === '/api/site' && method === 'GET') {
        const [content, mediaCache] = await Promise.all([readSite(), oss.publicMediaConfig()]);
        jsonCached(req, res, 'site', content.revision, { ok: true, revision: content.revision, site: content.site, mediaCache }); return;
      }
      if (path === '/api/works' && method === 'GET') {
        const content = await readWorks();
        const works = sortWorks(content.works).filter((item) => item.status === 'published').map(({ status, version, updatedAt, ...item }) => ({
          ...item,
          href: `/works/${item.id}.html`,
        }));
        jsonCached(req, res, 'works', content.revision, { ok: true, revision: content.revision, works }); return;
      }
      if (path === '/api/team' && method === 'GET') {
        const content = await readTeam();
        const members = sortTeam(content.members).filter((item) => item.status === 'published').map(({ status, version, updatedAt, ...item }) => item);
        jsonCached(req, res, 'team', content.revision, { ok: true, revision: content.revision, members }); return;
      }
      if (path === '/api/partners' && method === 'GET') {
        const content = await readPartners();
        const partners = sortPartners(content.partners).filter((item) => item.status === 'published').map(({ status, version, updatedAt, ...item }) => item);
        jsonCached(req, res, 'partners', content.revision, { ok: true, revision: content.revision, partners }); return;
      }
      if (path === '/api/news' && method === 'GET') {
        const content = await readContent();
        const articles = sortArticles(content.articles).filter((item) => item.status === 'published' && !item.deletedAt).map(({ status, version, deletedAt, ...item }) => item);
        jsonCached(req, res, 'news', content.revision, { ok: true, revision: content.revision, articles }); return;
      }
      const media = path.match(allMediaPattern);
      if (media && ['GET', 'HEAD'].includes(method)) {
        let handle;
        let info;
        try {
          handle = await open(join(uploadsPath, media[1]), 'r');
          info = await handle.stat();
          if (!info.isFile()) throw new Error('Invalid media');
        } catch {
          if (handle) await handle.close();
          throw new ApiError(404, '媒体文件不存在。');
        }
        if (res.destroyed || res.writableEnded) { await handle.close(); return; }
        const ext = media[1].split('.').pop();
        const type = Object.keys(mediaTypes).find((item) => mediaTypes[item] === ext) || 'application/octet-stream';
        const isVideo = Boolean(videoTypes[type]);
        const commonHeaders = {
          'Content-Type': type,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': isVideo
            ? "default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; sandbox"
            : "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        };
        const rangeHeader = req.headers.range;
        if (isVideo && typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
          let start = 0;
          let end = info.size - 1;
          let valid = Boolean(match && (match[1] !== '' || match[2] !== '') && info.size > 0);
          if (valid && match) {
            if (match[1] === '') {
              const suffix = Number(match[2]);
              start = Math.max(0, info.size - suffix);
            } else {
              start = Number(match[1]);
              if (match[2] !== '') end = Math.min(info.size - 1, Number(match[2]));
            }
            if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= info.size || end < start) {
              valid = false;
            }
          }
          if (!valid) {
            await handle.close();
            res.writeHead(416, { ...commonHeaders, 'Content-Range': `bytes */${info.size}` });
            res.end();
            return;
          }
          res.writeHead(206, {
            ...commonHeaders,
            'Content-Range': `bytes ${start}-${end}/${info.size}`,
            'Content-Length': end - start + 1,
          });
          if (method === 'HEAD') { await handle.close(); res.end(); return; }
          const stream = handle.createReadStream({ start, end });
          stream.on('error', () => res.destroy());
          res.on('close', () => stream.destroy());
          stream.pipe(res);
          return;
        }
        res.writeHead(200, { ...commonHeaders, 'Content-Length': info.size });
        if (method === 'HEAD') { await handle.close(); res.end(); return; }
        const stream = handle.createReadStream();
        stream.on('error', () => res.destroy());
        res.on('close', () => stream.destroy());
        stream.pipe(res);
        return;
      }
      if (path === '/api/news/admin/session' && method === 'GET') {
        const configured = Boolean(await authHash());
        let current;
        try { current = session(req); } catch { /* A missing session is the login screen. */ }
        let setupAllowed = false;
        try {
          const host = new URL(`http://${req.headers.host}`).hostname;
          setupAllowed = !configured && loopback(host) && localPeer(req.socket.remoteAddress) && !req.headers.forwarded && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'];
        } catch { /* No local setup on malformed or remote hosts. */ }
        json(res, 200, {
          ok: true,
          authenticated: Boolean(current),
          setupAllowed,
          configured,
          passwordManagedByEnv: Boolean(env.NEWS_ADMIN_PASSWORD_HASH),
          ...(current ? { csrf: current.csrf } : {}),
        });
        return;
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
              await mkdir(directory, { recursive: true });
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
      if (path === '/api/news/admin/password' && method === 'PUT') {
        if (env.NEWS_ADMIN_PASSWORD_HASH) throw new ApiError(400, '当前管理密码由服务器环境变量托管，请在服务器环境配置中修改。');
        const finishAttempt = throttle(req);
        let verified = false;
        try {
          const input = await body(req, 2048);
          if (typeof input?.currentPassword !== 'string' || !input.currentPassword) throw new ApiError(400, '请输入当前管理密码。');
          validatePassword(input?.newPassword);
          await lock(async () => {
            const existing = await authHash();
            if (!existing || !await verifyPassword(input.currentPassword, existing)) throw new ApiError(401, '当前管理密码不正确。');
            verified = true;
            await mkdir(directory, { recursive: true });
            await atomicWrite(authPath, { passwordHash: await passwordHash(input.newPassword), updatedAt: new Date().toISOString() });
          });
          sessions.clear();
          issueSession(req, res, { message: '管理密码已更新，其他已登录窗口需重新登录。' });
          return;
        } finally { finishAttempt(verified); }
      }
      if (path === '/api/news/admin/site' && method === 'GET') {
        const content = await readSite();
        json(res, 200, { ok: true, revision: content.revision, version: content.version, updatedAt: content.updatedAt, site: content.site });
        return;
      }
      if (path === '/api/news/admin/site' && method === 'PUT') {
        const input = await body(req, 128 * 1024);
        if (!input || typeof input !== 'object' || Array.isArray(input) || !Number.isSafeInteger(input.version) || input.version < 1) {
          throw new ApiError(400, '网站设置版本无效，请重新载入后重试。');
        }
        const saved = await siteLock(async () => {
          const currentSite = await readSite(true);
          if (input.version !== currentSite.version) throw new ApiError(409, '网站设置已被其他窗口修改，请重新载入后再保存。');
          const rawNext = input.patch && typeof input.patch === 'object' && !Array.isArray(input.patch)
            ? { ...currentSite.site, ...input.patch }
            : input.site;
          const clean = siteConfigInput(rawNext);
          return saveSite(currentSite, clean);
        });
        json(res, 200, { ok: true, revision: saved.revision, version: saved.version, updatedAt: saved.updatedAt, site: saved.site });
        return;
      }
      if (path === '/api/news/admin/works' && method === 'GET') {
        const content = await readWorks();
        json(res, 200, { ok: true, revision: content.revision, works: sortWorks(content.works) });
        return;
      }
      if (path === '/api/news/admin/works/reorder' && method === 'POST') {
        const input = await body(req, 16 * 1024);
        const saved = await worksLock(async () => {
          const content = await readWorks(true);
          const reordered = reorderItems(sortWorks(content.works), input?.ids);
          return saveWorks(content, reordered);
        });
        json(res, 200, { ok: true, revision: saved.revision, works: saved.works });
        return;
      }
      const workPath = path.match(/^\/api\/news\/admin\/works\/([a-zA-Z0-9_-]{1,100})$/);
      if (workPath && method === 'DELETE') {
        const input = await body(req, 2048);
        if (!input || typeof input !== 'object' || Array.isArray(input) || !Number.isSafeInteger(input.version) || input.version < 1) throw new ApiError(400, '作品版本无效，请重新载入后重试。');
        const id = workPath[1];
        await worksLock(async () => {
          const content = await readWorks(true);
          const previous = content.works.find((item) => item.id === id);
          if (!previous) throw new ApiError(404, '作品已不存在。');
          if (input.version !== previous.version) throw new ApiError(409, '这部作品已被其他窗口修改，请重新载入后再操作。');
          await saveWorks(content, content.works.filter((item) => item.id !== id));
        });
        json(res, 200, { ok: true });
        return;
      }
      if ((path === '/api/news/admin/works' && method === 'POST') || (workPath && method === 'PUT')) {
        const input = await body(req, 32 * 1024);
        const clean = workInput(input);
        const customSlug = !workPath && typeof input.slug === 'string' && input.slug.trim() ? input.slug.trim().toLowerCase() : '';
        if (customSlug && !slugPattern.test(customSlug)) {
          throw new ApiError(400, '自定义网址标识仅支持小写字母、数字、连字符和下划线（以字母或数字开头）。');
        }
        const work = await worksLock(async () => {
          const content = await readWorks(true);
          if (input.requestId !== undefined && (typeof input.requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(input.requestId))) throw new ApiError(400, '保存标识无效。');
          const id = workPath ? workPath[1] : customSlug || input.requestId || randomUUID();
          const previous = content.works.find((item) => item.id === id);
          if (workPath && !previous) throw new ApiError(404, '作品已不存在。');
          if (!workPath && previous) {
            if (customSlug) throw new ApiError(409, '这个作品网址标识已被占用，请更换一个标识或留空自动生成。');
            const previousInput = workInput(previous);
            const keys = Object.keys({ ...previousInput, ...clean });
            if (keys.every((key) => previousInput[key] === clean[key])) return previous;
            throw new ApiError(409, '这部作品已经保存，请从列表重新打开。');
          }
          if (previous && input.version !== previous.version) throw new ApiError(409, '这部作品已被其他窗口修改，请重新载入后再保存。');
          if (!previous && content.works.length >= 1000) throw new ApiError(400, '作品数量已达上限。');
          const next = { ...clean, id, version: (previous?.version || 0) + 1, updatedAt: new Date().toISOString() };
          await saveWorks(content, [...content.works.filter((item) => item.id !== id), next]);
          return next;
        });
        json(res, workPath ? 200 : 201, { ok: true, work });
        return;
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
      if (path === '/api/news/admin/oss-settings' && ['GET', 'PUT'].includes(method)) {
        const settings = method === 'GET' ? await oss.viewAdminSettings() : await oss.saveAdminSettings(await body(req, 8192));
        json(res, 200, { ok: true, settings }); return;
      }
      if (path === '/api/news/admin/oss-settings/verify' && method === 'POST') {
        await body(req, 1024);
        const result = await oss.verifyConnectivity();
        json(res, 200, { ok: true, ...result }); return;
      }
      if (path === '/api/news/admin/oss-settings/sync' && method === 'POST') {
        await body(req, 1024);
        const result = await oss.syncAllSiteMedia();
        json(res, 200, { ok: true, ...result }); return;
      }
      if (path === '/api/news/admin/inquiries/export' && method === 'GET') {
        const params = new URL(req.url, 'http://localhost').searchParams;
        const rows = await inquiries.exportAll({ query: params.get('q') || '', status: params.get('status') || 'all' });
        const statusMap = { new: '待处理', in_progress: '处理中', done: '已完成' };
        const mailMap = { sending: '发送中', sent: '已发送', failed: '未确认发送', unconfigured: '未发送', unknown: '状态待确认' };
        const header = ['收到时间', '处理状态', '姓名', '联系电话', '单位或团队', '合作方向', '项目需求', '内部备注', '邮件通知状态', '最后更新时间'].map(csvCell).join(',');
        const lines = rows.map((r) => [
          r.receivedAt,
          statusMap[r.status] || r.status,
          r.contact.name,
          r.contact.phone,
          r.contact.organization,
          r.contact.cooperation,
          r.contact.message,
          r.note,
          mailMap[r.email?.status] || r.email?.status || '',
          r.updatedAt,
        ].map(csvCell).join(','));
        const csv = `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
        const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="zhifan-inquiries-${stamp}.csv"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(csv);
        return;
      }
      if (path === '/api/news/admin/media' && method === 'GET') {
        const [newsData, partnersData, teamData, worksData, siteData] = await Promise.all([
          readContent(), readPartners(), readTeam(), readWorks(), readSite(),
        ]);
        const referencedUrls = new Set([
          ...newsData.articles.flatMap((a) => [a.cover, a.video]),
          ...partnersData.partners.flatMap((p) => [p.logo, p.logoSource]),
          ...teamData.members.map((m) => m.avatar),
          ...worksData.works.flatMap((w) => [w.image, w.video]),
          ...(siteData.site.heroCopy || []).flatMap((h) => [h.video, h.poster]),
          siteData.site.company.wechatQr,
          siteData.site.company.companyPoster,
          siteData.site.company.companyVideo,
          siteData.site.alliance.image,
        ].filter(Boolean));
        const names = (await readdir(uploadsPath).catch(() => [])).filter((name) => /^[a-f0-9-]{36}\.(?:jpg|png|webp|svg|mp4|webm|mov)$/.test(name));
        const nowMs = Date.now();
        const files = (await Promise.all(names.map(async (name) => {
          const info = await stat(join(uploadsPath, name)).catch(() => null);
          if (!info?.isFile()) return null;
          const url = `/api/news/media/${name}`;
          const kind = /\.(?:mp4|webm|mov)$/.test(name) ? 'video' : 'image';
          const protectedRecent = nowMs - info.mtimeMs < orphanGraceMs;
          return { name, url, kind, size: info.size, updatedAt: info.mtime.toISOString(), referenced: referencedUrls.has(url) || protectedRecent };
        }))).filter(Boolean).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        json(res, 200, { ok: true, files });
        return;
      }
      if (path === '/api/news/admin/media/cleanup' && method === 'POST') {
        await body(req, 1024);
        const [newsData, partnersData, teamData, worksData, siteData] = await Promise.all([
          readContent(), readPartners(), readTeam(), readWorks(), readSite(),
        ]);
        const referencedUrls = new Set([
          ...newsData.articles.flatMap((a) => [a.cover, a.video]),
          ...partnersData.partners.flatMap((p) => [p.logo, p.logoSource]),
          ...teamData.members.map((m) => m.avatar),
          ...worksData.works.flatMap((w) => [w.image, w.video]),
          ...(siteData.site.heroCopy || []).flatMap((h) => [h.video, h.poster]),
          siteData.site.company.wechatQr,
          siteData.site.company.companyPoster,
          siteData.site.company.companyVideo,
          siteData.site.alliance.image,
        ].filter(Boolean));
        const names = (await readdir(uploadsPath).catch(() => [])).filter((name) => /^[a-f0-9-]{36}\.(?:jpg|png|webp|svg|mp4|webm|mov)$/.test(name));
        const nowMs = Date.now();
        let removedCount = 0;
        let freedBytes = 0;
        for (const name of names) {
          const url = `/api/news/media/${name}`;
          if (referencedUrls.has(url)) continue;
          const target = join(uploadsPath, name);
          const info = await stat(target).catch(() => null);
          if (info?.isFile() && nowMs - info.mtimeMs >= orphanGraceMs) {
            const ok = await unlink(target).then(() => true).catch(() => false);
            if (ok) { removedCount++; freedBytes += info.size; }
          }
        }
        json(res, 200, { ok: true, removedCount, freedBytes });
        return;
      }
      if (path === '/api/news/admin/backups' && method === 'GET') {
        const scope = new URL(req.url, 'http://localhost').searchParams.get('scope') || 'site';
        const dirs = { site: siteDirectory, works: worksDirectory, team: teamDirectory, partners: partnerDirectory, news: directory };
        if (!dirs[scope]) throw new ApiError(400, '备份模块类型无效。');
        const backupsDir = join(dirs[scope], 'backups');
        const names = (await readdir(backupsDir).catch(() => [])).filter((n) => /^\d{8}-[a-f0-9-]+\.json$/.test(n)).sort().reverse();
        const backups = (await Promise.all(names.slice(0, 20).map(async (file) => {
          const info = await stat(join(backupsDir, file)).catch(() => null);
          const raw = await readFile(join(backupsDir, file), 'utf8').catch(() => null);
          if (!info || !raw) return null;
          let parsed = {};
          try { parsed = JSON.parse(raw); } catch { return null; }
          const count = scope === 'site' ? undefined : Array.isArray(parsed.works) ? parsed.works.length : Array.isArray(parsed.members) ? parsed.members.length : Array.isArray(parsed.partners) ? parsed.partners.length : Array.isArray(parsed.articles) ? parsed.articles.length : 0;
          return { file, revision: parsed.revision ?? 0, savedAt: info.mtime.toISOString(), count };
        }))).filter(Boolean);
        json(res, 200, { ok: true, scope, backups });
        return;
      }
      if (path === '/api/news/admin/backups/restore' && method === 'POST') {
        const input = await body(req, 2048);
        const scope = input?.scope;
        const file = input?.file;
        if (!['site', 'works', 'team', 'partners', 'news'].includes(scope) || typeof file !== 'string' || !/^\d{8}-[a-f0-9-]+\.json$/.test(file)) {
          throw new ApiError(400, '回滚备份参数无效。');
        }
        const dirs = { site: siteDirectory, works: worksDirectory, team: teamDirectory, partners: partnerDirectory, news: directory };
        const raw = await readFile(join(dirs[scope], 'backups', file), 'utf8').catch(() => { throw new ApiError(404, '备份快照文件不存在。'); });
        const snap = JSON.parse(raw);
        let revision = 0;
        if (scope === 'site') {
          const clean = siteConfigInput(snap.site);
          const saved = await siteLock(async () => saveSite(await readSite(true), clean));
          revision = saved.revision;
        } else if (scope === 'works') {
          if (!Array.isArray(snap.works)) throw new ApiError(400, '作品快照格式无效。');
          const items = snap.works.map((w) => ({ ...workInput(w), id: w.id, version: (w.version || 0) + 1, updatedAt: new Date().toISOString() }));
          const saved = await worksLock(async () => saveWorks(await readWorks(true), items));
          revision = saved.revision;
        } else if (scope === 'team') {
          if (!Array.isArray(snap.members)) throw new ApiError(400, '团队快照格式无效。');
          const items = snap.members.map((m) => ({ ...teamMemberInput(m), id: m.id, version: (m.version || 0) + 1, updatedAt: new Date().toISOString() }));
          const saved = await teamLock(async () => saveTeam(await readTeam(true), items));
          revision = saved.revision;
        } else if (scope === 'partners') {
          if (!Array.isArray(snap.partners)) throw new ApiError(400, '合作单位快照格式无效。');
          const items = snap.partners.map((p) => ({ ...partnerInput(p), id: p.id, version: (p.version || 0) + 1, updatedAt: new Date().toISOString() }));
          const saved = await partnerLock(async () => savePartners(await readPartners(true), items));
          revision = saved.revision;
        } else if (scope === 'news') {
          if (!Array.isArray(snap.articles)) throw new ApiError(400, '新闻快照格式无效。');
          const items = snap.articles.map((a) => ({ ...articleInput(a), id: a.id, ...(a.deletedAt ? { deletedAt: a.deletedAt } : {}), version: (a.version || 0) + 1, updatedAt: new Date().toISOString() }));
          const saved = await lock(async () => saveContent(await readContent(true), items));
          revision = saved.revision;
        }
        json(res, 200, { ok: true, scope, revision });
        return;
      }
      if (path === '/api/news/admin/backup-bundle' && method === 'GET') {
        const [newsData, partnersData, teamData, worksData, siteData] = await Promise.all([
          readContent(), readPartners(), readTeam(), readWorks(), readSite(),
        ]);
        const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
        const bundle = {
          schema: 1,
          exportedAt: new Date().toISOString(),
          site: siteData.site,
          works: worksData.works,
          team: teamData.members,
          partners: partnersData.partners,
          articles: newsData.articles,
        };
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="zhifan-cms-backup-${stamp}.json"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(JSON.stringify(bundle, null, 2) + '\n');
        return;
      }
      if (path === '/api/news/admin/backup-bundle' && method === 'POST') {
        const input = await body(req, 2 * 1024 * 1024);
        if (!input || typeof input !== 'object' || input.schema !== 1) throw new ApiError(400, '备份包格式无效（需为 schema 1）。');
        const cleanSite = siteConfigInput(input.site);
        if (!Array.isArray(input.works) || !Array.isArray(input.team) || !Array.isArray(input.partners) || !Array.isArray(input.articles)) {
          throw new ApiError(400, '备份包缺少必要的数据模块。');
        }
        const now = new Date().toISOString();
        const cleanWorks = input.works.map((w) => {
          if (!idPattern.test(w.id)) throw new ApiError(400, '作品 ID 格式无效。');
          return { ...workInput(w), id: w.id, version: (w.version || 0) + 1, updatedAt: now };
        });
        const cleanTeam = input.team.map((m) => {
          if (!idPattern.test(m.id)) throw new ApiError(400, '团队成员 ID 格式无效。');
          return { ...teamMemberInput(m), id: m.id, version: (m.version || 0) + 1, updatedAt: now };
        });
        const cleanPartners = input.partners.map((p) => {
          if (!idPattern.test(p.id)) throw new ApiError(400, '合作单位 ID 格式无效。');
          return { ...partnerInput(p), id: p.id, version: (p.version || 0) + 1, updatedAt: now };
        });
        const cleanArticles = input.articles.map((a) => {
          if (!idPattern.test(a.id)) throw new ApiError(400, '新闻 ID 格式无效。');
          return { ...articleInput(a), id: a.id, ...(a.deletedAt ? { deletedAt: a.deletedAt } : {}), version: (a.version || 0) + 1, updatedAt: now };
        });
        await siteLock(async () => saveSite(await readSite(true), cleanSite));
        await worksLock(async () => saveWorks(await readWorks(true), cleanWorks));
        await teamLock(async () => saveTeam(await readTeam(true), cleanTeam));
        await partnerLock(async () => savePartners(await readPartners(true), cleanPartners));
        await lock(async () => saveContent(await readContent(true), cleanArticles));
        json(res, 200, { ok: true, message: '全站备份包已成功校验并恢复，原有数据已自动生成备份快照。' });
        return;
      }
      if (path === '/api/news/admin/inquiries' && method === 'GET') {
        const params = new URL(req.url, 'http://localhost').searchParams;
        const result = await inquiries.list({ query: params.get('q') || '', status: params.get('status') || 'all', page: Number(params.get('page') || 1) });
        json(res, 200, { ok: true, ...result }); return;
      }
      if (path === '/api/news/admin/team' && method === 'GET') {
        const content = await readTeam();
        json(res, 200, { ok: true, revision: content.revision, members: sortTeam(content.members) }); return;
      }
      if (path === '/api/news/admin/team/reorder' && method === 'POST') {
        const input = await body(req, 16 * 1024);
        const saved = await teamLock(async () => {
          const content = await readTeam(true);
          const reordered = reorderItems(sortTeam(content.members), input?.ids);
          return saveTeam(content, reordered);
        });
        json(res, 200, { ok: true, revision: saved.revision, members: saved.members });
        return;
      }
      const teamPath = path.match(/^\/api\/news\/admin\/team\/([a-zA-Z0-9_-]{1,100})$/);
      if (teamPath && method === 'DELETE') {
        const input = await body(req, 2048);
        if (!input || typeof input !== 'object' || Array.isArray(input) || !Number.isSafeInteger(input.version) || input.version < 1) throw new ApiError(400, '团队成员版本无效，请重新载入后重试。');
        const id = teamPath[1];
        await teamLock(async () => {
          const content = await readTeam(true);
          const previous = content.members.find((item) => item.id === id);
          if (!previous) throw new ApiError(404, '团队成员已不存在。');
          if (input.version !== previous.version) throw new ApiError(409, '这位团队成员已被其他窗口修改，请重新载入后再操作。');
          await saveTeam(content, content.members.filter((item) => item.id !== id));
        });
        json(res, 200, { ok: true }); return;
      }
      if ((path === '/api/news/admin/team' && method === 'POST') || (teamPath && method === 'PUT')) {
        const input = await body(req, 16 * 1024);
        const clean = teamMemberInput(input);
        const member = await teamLock(async () => {
          const content = await readTeam(true);
          if (input.requestId !== undefined && (typeof input.requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(input.requestId))) throw new ApiError(400, '保存标识无效。');
          const id = teamPath ? teamPath[1] : input.requestId || randomUUID();
          const previous = content.members.find((item) => item.id === id);
          if (teamPath && !previous) throw new ApiError(404, '团队成员已不存在。');
          if (!teamPath && previous) {
            const previousInput = teamMemberInput(previous);
            const keys = Object.keys({ ...previousInput, ...clean });
            if (keys.every((key) => previousInput[key] === clean[key])) return previous;
            throw new ApiError(409, '这位团队成员已经保存，请从列表重新打开。');
          }
          if (previous && input.version !== previous.version) throw new ApiError(409, '这位团队成员已被其他窗口修改，请重新载入后再保存。');
          if (!previous && content.members.length >= 1000) throw new ApiError(400, '团队成员数量已达上限。');
          const next = { ...clean, id, version: (previous?.version || 0) + 1, updatedAt: new Date().toISOString() };
          await saveTeam(content, [...content.members.filter((item) => item.id !== id), next]);
          return next;
        });
        json(res, teamPath ? 200 : 201, { ok: true, member }); return;
      }
      if (path === '/api/news/admin/partners' && method === 'GET') {
        const content = await readPartners();
        json(res, 200, { ok: true, revision: content.revision, partners: sortPartners(content.partners) }); return;
      }
      if (path === '/api/news/admin/partners/reorder' && method === 'POST') {
        const input = await body(req, 16 * 1024);
        const saved = await partnerLock(async () => {
          const content = await readPartners(true);
          const reordered = reorderItems(sortPartners(content.partners), input?.ids);
          return savePartners(content, reordered);
        });
        json(res, 200, { ok: true, revision: saved.revision, partners: saved.partners });
        return;
      }
      const partnerPath = path.match(/^\/api\/news\/admin\/partners\/([a-zA-Z0-9_-]{1,100})$/);
      if (partnerPath && method === 'DELETE') {
        const input = await body(req, 2048);
        if (!input || typeof input !== 'object' || Array.isArray(input) || !Number.isSafeInteger(input.version) || input.version < 1) throw new ApiError(400, '合作单位版本无效，请重新载入后重试。');
        const id = partnerPath[1];
        await partnerLock(async () => {
          const content = await readPartners(true);
          const previous = content.partners.find((item) => item.id === id);
          if (!previous) throw new ApiError(404, '合作单位已不存在。');
          if (input.version !== previous.version) throw new ApiError(409, '这家合作单位已被其他窗口修改，请重新载入后再操作。');
          await savePartners(content, content.partners.filter((item) => item.id !== id));
        });
        json(res, 200, { ok: true }); return;
      }
      if ((path === '/api/news/admin/partners' && method === 'POST') || (partnerPath && method === 'PUT')) {
        const input = await body(req, 16 * 1024);
        const clean = partnerInput(input);
        const partner = await partnerLock(async () => {
          const content = await readPartners(true);
          if (input.requestId !== undefined && (typeof input.requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(input.requestId))) throw new ApiError(400, '保存标识无效。');
          const id = partnerPath ? partnerPath[1] : input.requestId || randomUUID();
          const previous = content.partners.find((item) => item.id === id);
          if (partnerPath && !previous) throw new ApiError(404, '合作单位已不存在。');
          if (!partnerPath && previous) {
            const previousInput = partnerInput(previous);
            const keys = Object.keys({ ...previousInput, ...clean });
            if (keys.every((key) => previousInput[key] === clean[key])) return previous;
            throw new ApiError(409, '这家合作单位已经保存，请从列表重新打开。');
          }
          if (previous && input.version !== previous.version) throw new ApiError(409, '这家合作单位已被其他窗口修改，请重新载入后再保存。');
          if (!previous && content.partners.length >= 1000) throw new ApiError(400, '合作单位数量已达上限。');
          const next = { ...clean, id, version: (previous?.version || 0) + 1, updatedAt: new Date().toISOString() };
          await savePartners(content, [...content.partners.filter((item) => item.id !== id), next]);
          return next;
        });
        json(res, partnerPath ? 200 : 201, { ok: true, partner }); return;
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
          await mail.sendInquiry(config, attempt.record.contact, undefined, { receivedAt: attempt.record.receivedAt });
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
        const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        if (videoTypes[type]) {
          const maxVideoBytes = 200 * 1024 * 1024;
          const declaredLength = Number(req.headers['content-length'] || 0);
          if (declaredLength > maxVideoBytes) {
            req.resume();
            throw new ApiError(413, '视频文件不能超过 200 MB。');
          }
          await mkdir(uploadsPath, { recursive: true });
          const tempName = `.${randomUUID()}.part`;
          const tempPath = join(uploadsPath, tempName);
          let handle;
          let size = 0;
          const headChunks = [];
          let headBytes = 0;
          try {
            handle = await open(tempPath, 'wx', 0o600);
            for await (const chunk of req) {
              size += chunk.length;
              if (size > maxVideoBytes) {
                req.resume();
                throw new ApiError(413, '视频文件不能超过 200 MB。');
              }
              if (headBytes < 32) {
                const slice = chunk.subarray(0, 32 - headBytes);
                headChunks.push(slice);
                headBytes += slice.length;
              }
              await handle.write(chunk);
            }
            if (!req.complete || req.aborted || (declaredLength > 0 && size !== declaredLength)) {
              throw new ApiError(400, '视频上传已中断，请重新上传完整文件。');
            }
            await handle.sync();
            await handle.close();
            handle = null;
            const header = Buffer.concat(headChunks);
            const boxType = header.length >= 8 ? header.subarray(4, 8).toString('ascii') : '';
            const validSig = type === 'video/webm'
              ? header.length >= 4 && header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3
              : header.length >= 12 && ['ftyp', 'moov', 'wide', 'mdat'].includes(boxType);
            if (!validSig || size < 64) {
              throw new ApiError(400, '视频格式无效，请上传标准 MP4、WebM 或 MOV 视频。');
            }
            const finalName = `${randomUUID()}.${videoTypes[type]}`;
            await rename(tempPath, join(uploadsPath, finalName));
            const ossUrl = await oss.mirrorCmsUpload(finalName, type).catch(() => null);
            json(res, 201, { ok: true, kind: 'video', url: `/api/news/media/${finalName}`, ...(ossUrl ? { ossUrl } : {}) });
            return;
          } catch (err) {
            if (handle) await handle.close().catch(() => {});
            await unlink(tempPath).catch(() => {});
            throw err;
          }
        }
        if (!imageTypes[type]) throw new ApiError(415, '请上传 JPG、PNG、WebP、SVG 图片，或 MP4、WebM、MOV 视频。');
        const image = await body(req, 10 * 1024 * 1024, true);
        const signature = type === 'image/png' ? image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : type === 'image/jpeg' ? image[0] === 255 && image[1] === 216 && image[2] === 255
            : type === 'image/webp' ? image.subarray(0, 4).toString() === 'RIFF' && image.subarray(8, 12).toString() === 'WEBP'
              : safeSvgBuffer(image);
        if (!signature || image.length < 24) throw new ApiError(400, '图片格式无效或包含不支持的内容。');
        await mkdir(uploadsPath, { recursive: true });
        const name = `${randomUUID()}.${imageTypes[type]}`;
        await writeFile(join(uploadsPath, name), image, { flag: 'wx', mode: 0o600 });
        const ossUrl = await oss.mirrorCmsUpload(name, type).catch(() => null);
        json(res, 201, { ok: true, kind: 'image', url: `/api/news/media/${name}`, ...(ossUrl ? { ossUrl } : {}) }); return;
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
          if (!itemPath && previous) {
            const previousInput = articleInput(previous);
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
      const known = error instanceof ApiError || error instanceof InquiryError || error instanceof MailError || error instanceof OssError;
      json(res, known ? error.status : 500, { ok: false, message: known ? error.message : '操作暂未完成，请稍后重试。' });
    }
  };
}
