import type { ServiceKey } from './site';
export interface ReferenceCase {
  id: string; title: string; category: ServiceKey; href: string; image: string;
  video?: string; description: string; sourceUrl: string;
}
// 企业知识库图片与授权场景配图；来源记录和参考素材保留在本地归档。
export const referenceCases: ReferenceCase[] = [];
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
  heroArtwork: ['/company/works/mad-queen.webp', '/company/works/red-sand.webp', '/company/works/garage-shadow.webp', '/company/works/white-robed.webp'],
  serviceImages: { training: '/company/training.webp', ai: '/company/production.webp', distribution: '/company/novadramas.webp', youth: '/company/youth-creation.webp', marketplace: '/company/creator-workspace.webp', film: '/company/films.webp' } satisfies Record<ServiceKey,string>,
  // 首页使用已核实 Unsplash License 的摄影配图；来源与原图存于本地归档，不代表公司实拍或平台界面。
  homeServiceImages: { training: '/company/services-refined/training.webp', ai: '/company/services-refined/ai.webp', distribution: '/company/services-refined/distribution.webp', youth: '/company/services-refined/youth.webp', marketplace: '/company/services-refined/marketplace.webp', film: '/company/services-refined/film.webp' } satisfies Record<ServiceKey,string>,
  serviceImageNotes: { youth: '机器人编程课堂场景配图', marketplace: '数字创作者工作台场景配图' } as Partial<Record<ServiceKey,string>>,
  caseImages: { 'mad-queen': '/company/works/mad-queen.webp', 'red-sand': '/company/works/red-sand.webp', 'garage-shadow': '/company/works/garage-shadow.webp', 'white-robed': '/company/works/white-robed.webp' } as Record<string,string>,
  caseVideos: {} as Record<string,string>, companyPoster: '/company/alliance.webp', companyPosterAlt: '智帆企业介绍资料中的园区景观', companyPosterCaption: '开放合作 · 共创产业生态', companyVideo: '',
  partnerLogos: [] as string[], honors: [] as string[], wechatQr: '', consultant: '',
  innerBanner: '/company/hero-brand.webp', innerBanners: {} as Record<string,string>,
};
export const referenceBanners: Record<ServiceKey | 'company' | 'contact' | 'news',string> = {
  training: '/company/hero-brand.webp', ai: '/company/hero-production.webp', distribution: '/company/hero-global.webp', youth: '/company/hero-brand.webp', marketplace: '/company/hero-brand.webp', film: '/company/hero-global.webp', company: '/company/hero-brand.webp', contact: '/company/hero-brand.webp', news: '/company/hero-brand.webp',
};
// statistics 为授权片场场景配图，不代表公司实拍；许可与来源保存在本地资料归档。
export const serviceArtwork = { statistics: '/company/statistics-cinema.webp', culture: '/company/hero-brand.webp', contact: '/company/hero-brand.webp' };
export const referencePartners: {image:string;title:string;sourceUrl:string}[] = [];
export const referenceHonors: {image:string;title:string;sourceUrl:string}[] = [];
