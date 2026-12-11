import type { ServiceKey } from './site';
export interface ReferenceCase {
  id: string; title: string; category: ServiceKey; href: string; image: string;
  video?: string; description: string; sourceUrl: string;
}
// 企业知识库图片与授权场景配图；来源记录和参考素材保留在本地归档。
export const referenceCases: ReferenceCase[] = [];
// 新闻原文配图按原始比例预留空间，避免裁掉人物、讲台文字与新闻台标。
export const companyNewsCoverSizes: Record<string, { width: number; height: number }> = {
  '/company/news-20261208/forum.webp': { width: 1269, height: 711 },
  '/company/news-20261208/global-gen-z.webp': { width: 1200, height: 750 },
  '/company/news-20261208/hainan-ai-dramas.webp': { width: 768, height: 432 },
  '/company/news-20261208/industry-haikou-emerging-careers.webp': { width: 1080, height: 675 },
  '/company/news-20261208/industry-cctv-ai-employment.webp': { width: 1200, height: 675 },
  '/company/news-20261208/industry-hainan-ai-industry-base.webp': { width: 1078, height: 674 },
};
// 首页影片依次完整播放；顺序由 ended 事件推进，单片不循环。
export const heroFilms = [
  { title: '流光', english: 'REFRACTION', src: '/company/hero-films/hero-02-refraction.optimized.mp4', efficientSrc: '/company/hero-films/hero-02-refraction.efficient.mp4', poster: '/company/hero-films/hero-02-refraction.poster.jpg' },
  { title: '越界', english: 'CROSSING', src: '/company/hero-films/hero-01-crossing.optimized.mp4', efficientSrc: '/company/hero-films/hero-01-crossing.efficient.mp4', poster: '/company/hero-films/hero-01-crossing.poster.jpg' },
  { title: '凌空', english: 'ASCENT', src: '/company/hero-films/hero-03-ascent.optimized.mp4', efficientSrc: '/company/hero-films/hero-03-ascent.efficient.mp4', poster: '/company/hero-films/hero-03-ascent.poster.jpg' },
];
export const media = {
  logoLight: '/company/logo-light.png', logoDark: '/company/logo-color.png',
  heroImages: ['/company/hero-brand.webp', '/company/hero-production.webp', '/company/hero-global.webp'],
  heroVideos: [] as string[],
  heroArtwork: ['/company/novadrama-works-20261207/bespoke.webp', '/company/novadrama-works-20261207/hollow-walls.webp', '/company/novadrama-works-20261207/mad-queen.webp', '/company/novadrama-works-20261207/red-sand.webp', '/company/novadrama-works-20261207/garage-shadow.webp', '/company/novadrama-works-20261207/white-robed.webp'],
  serviceImages: { training: '/company/business-refresh-20261207/training.webp', ai: '/company/business-refresh-20261207/ai.webp', distribution: '/company/business-refresh-20261207/distribution.webp', youth: '/company/business-refresh-20261207/youth-digital-art.webp', marketplace: '/company/platform-20261207/fragrance-poster.webp', film: '/company/services-refined/film.webp' } satisfies Record<ServiceKey,string>,
  // 科创使用数位绘画题材配图；作品海报直接取自 NOVADRAMAS；影视制作使用独立片场摄影避免与下方代表作品重复。
  homeServiceImages: { training: '/company/business-refresh-20261207/training.webp', ai: '/company/business-refresh-20261207/ai.webp', distribution: '/company/business-refresh-20261207/distribution.webp', youth: '/company/business-refresh-20261207/youth-digital-art.webp', marketplace: '/company/platform-20261207/fragrance-poster.webp', film: '/company/services-refined/film.webp' } satisfies Record<ServiceKey,string>,
  serviceImageNotes: { training: '影视创作流程 · AI 概念示意', ai: '戏笙真实画布 · 人物、场景与品牌参考', distribution: 'NOVADRAMAS 实际界面 · 精选短剧片库', youth: '数位绘画创作 · 场景配图', marketplace: '品牌创作服务 · AI 视觉概念', film: '影视拍摄与 AI 视听制作 · 场景配图' } as Partial<Record<ServiceKey,string>>,
  caseImages: {
    bespoke: '/company/novadrama-works-20261207/bespoke.webp',
    'hollow-walls': '/company/novadrama-works-20261207/hollow-walls.webp',
    'mad-queen': '/company/novadrama-works-20261207/mad-queen.webp',
    'red-sand': '/company/novadrama-works-20261207/red-sand.webp',
    'garage-shadow': '/company/novadrama-works-20261207/garage-shadow.webp',
    'white-robed': '/company/novadrama-works-20261207/white-robed.webp',
    'caught-cheating': '/company/novadrama-works-20261207/caught-cheating.webp',
    'lost-causes-only': '/company/novadrama-works-20261207/lost-causes-only.webp',
    'break-up-by-the-script': '/company/novadrama-works-20261207/break-up-by-the-script.webp',
    quartet: '/company/novadrama-works-20261207/quartet.webp',
    'his-dead-wife': '/company/novadrama-works-20261207/his-dead-wife.webp',
    'before-we-inherit': '/company/novadrama-works-20261207/before-we-inherit.webp',
    'blood-moon-vow': '/company/novadrama-works-20261207/blood-moon-vow.webp',
    'last-table': '/company/novadrama-works-20261207/last-table.webp',
    'inheritor-password': '/company/novadrama-works-20261207/inheritor-password.webp',
    'zombies-hidden': '/company/novadrama-works-20261207/zombies-hidden.webp',
    'mind-reading-maid': '/company/novadrama-works-20261207/mind-reading-maid.webp',
    'deadly-gamble': '/company/novadrama-works-20261207/deadly-gamble.webp',
    'panda-thief': '/company/novadrama-works-20261207/panda-thief.webp',
  } as Record<string,string>,
  caseVideos: {} as Record<string,string>, companyPoster: '/company/alliance.png', companyPosterAlt: '智帆企业介绍资料中的园区景观', companyPosterCaption: '开放合作 · 共创产业生态', companyVideo: '',
  partnerLogos: [] as string[], honors: [] as string[], wechatQr: '', consultant: '',
  innerBanner: '/company/hero-brand.webp', innerBanners: {} as Record<string,string>,
};
// 画布由官方 CLI 整理真实分镜与已有素材；其他动态场景为 AI 创作示例。
export type ShowcaseVisual = { src: string; alt: string; caption: string; video?: string };
export const platformFeatureVisuals: Record<'nodes' | 'models' | 'references' | 'tasks', ShowcaseVisual> = {
  nodes: { src: media.serviceImages.ai, alt: '戏笙真实创作画布中的图片节点与素材连线', caption: '真实画布 · 节点与连线' },
  models: { src: '/company/platform-20261208/models-beauty.webp', alt: '戏笙画布实机截图：完整视频创作面板、原生模型菜单与人物场景参考', caption: '模型与规格' },
  references: { src: '/company/platform-20261207/canvas-workspace.webp', alt: '戏笙公开演示画布中的三组参考图片与对应镜头素材', caption: '公开演示画布 · 参考与镜头素材' },
  tasks: { src: '/company/platform-20261208/tasks-beauty.webp', alt: '戏笙平台两条真实已完成任务记录及其对应的香氛与海岸成片画面组合展示', caption: '生成任务' },
};
export const canvasShowcase: (ShowcaseVisual & { title: string })[] = [
  { title: '创作画布', src: media.serviceImages.ai, alt: '通过官方 CLI 排版的戏笙真实画布，包含人物、场景、品牌参考图片与素材连线', caption: '戏笙真实画布 · 人物、场景与品牌参考' },
  { title: '资产生成', src: '/company/platform-20261207/fragrance-poster.webp', video: '/company/platform-20261207/fragrance.mp4', alt: '湖畔山水、丝绸与暖光中的香氛产品视觉概念', caption: '品牌光影 · AI 创作示例' },
  { title: '分镜画面', src: '/company/platform-20261207/story-open.webp', alt: '提灯角色与山间建筑构成的故事开场视觉概念', caption: '故事镜头 · AI 创作示例' },
];
export const aiStageVisuals: Record<string, ShowcaseVisual> = {
  '剧本拆解': { src: '/company/platform-20261207/coast-poster.webp', video: '/company/platform-20261207/coast.mp4', alt: '山海之间的角色与故事开场画面', caption: '山海叙事 · AI 创作概念' },
  '资产生成': canvasShowcase[1],
  '分镜制作': { src: media.serviceImages.ai, alt: canvasShowcase[0].alt, caption: '真实画布 · 镜头说明与视觉参考' },
  '视频与后期': { src: '/company/platform-20261207/architecture-poster.webp', video: '/company/platform-20261207/architecture.mp4', alt: '海边拱廊、树影与日光构成的流动镜头', caption: '空间镜头 · AI 创作示例' },
  '创客集市': { src: media.serviceImages.marketplace, video: '/company/platform-20261207/fragrance.mp4', alt: '作为品牌创作服务示例的香氛产品视觉概念', caption: media.serviceImageNotes.marketplace || '' },
};
export const referenceBanners: Record<ServiceKey | 'company' | 'contact' | 'news',string> = {
  training: '/company/hero-brand.webp', ai: '/company/hero-production.webp', distribution: '/company/hero-global.webp', youth: '/company/hero-brand.webp', marketplace: '/company/hero-brand.webp', film: '/company/hero-global.webp', company: '/company/hero-brand.webp', contact: '/company/hero-brand.webp', news: '/company/hero-brand.webp',
};
// statistics 为授权片场场景配图，不代表公司实拍；许可与来源保存在本地资料归档。
export const serviceArtwork = { statistics: '/company/statistics-cinema.webp', culture: '/company/hero-brand.webp', contact: '/company/hero-brand.webp' };
export const referencePartners: {image:string;title:string;sourceUrl:string}[] = [];
export const referenceHonors: {image:string;title:string;sourceUrl:string}[] = [];
