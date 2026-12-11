import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  caseStudies,
  company as seedCompany,
  cooperationChannels as seedCooperationChannels,
  heroCopy as seedHeroCopy,
  platforms as seedPlatforms,
  primaryPlatforms as seedPrimaryPlatforms,
  primaryServices as seedPrimaryServices,
  services as seedServices,
  type Platform,
  type Service,
  type ServiceKey,
} from './site';
import { media } from './media';
import { alliance as seedAlliance, milestones as seedMilestones, network as seedNetwork } from '../features/company/content';
import { useLanguage } from '../i18n/LanguageContext';
import { localizeSiteConfig, localizeWorks } from '../i18n/translations';
import { configureSiteMediaCache, type SiteMediaCacheConfig } from '../utils/ossMedia';

export interface SiteCompanyConfig {
  name: string;
  shortName: string;
  english: string;
  tagline: string;
  vision: string;
  location: string;
  address: string;
  email: string;
  phone: string;
  wechatQr: string;
  wechatLabel: string;
  icp: string;
  publicSecurityFiling: string;
  footerMotto: string;
  summary: string;
  companyPoster: string;
  companyPosterAlt: string;
  companyPosterCaption: string;
  companyVideo: string;
}

export interface SiteHeroSlide {
  eyebrow: string;
  title: string;
  description: string;
  href: string;
  label: string;
  video?: string;
  poster?: string;
  filmTitle?: string;
  filmEnglish?: string;
}

export interface SiteStatistic {
  value: number;
  unit: string;
  label: string;
}

export interface SitePlatformConfig extends Platform {
  chapterLabel: string;
}

export interface SiteCooperationChannel {
  id: string;
  title: string;
  description: string;
  items: string[];
}

export interface SiteAllianceConfig {
  name: string;
  description: string;
  established: string;
  foundingMembers: string;
  image: string;
  directions: { title: string; description: string }[];
  principles: string[];
}

export interface SiteMilestone {
  id: string;
  date: string;
  label: string;
  title: string;
  description: string;
  linkLabel: string;
  linkHref: string;
}

export interface SiteNetworkNode {
  id: string;
  region: string;
  locations: string;
  focus: string;
}

export interface SiteMilestonesSection {
  title: string;
  lead: string;
  networkTitle: string;
  networkLead: string;
}

export interface SiteTeamPillar {
  code: string;
  english: string;
  title: string;
  description: string;
}

export interface SiteTeamSectionConfig {
  eyebrow: string;
  title: string;
  lead: string;
  pillarsHeading: string;
  ctaText: string;
  pillars: SiteTeamPillar[];
}

export interface SiteConfig {
  company: SiteCompanyConfig;
  heroCopy: SiteHeroSlide[];
  statistics: SiteStatistic[];
  services: Service[];
  platforms: SitePlatformConfig[];
  cooperationChannels: SiteCooperationChannel[];
  alliance: SiteAllianceConfig;
  milestonesSection: SiteMilestonesSection;
  milestones: SiteMilestone[];
  network: SiteNetworkNode[];
  teamSection: SiteTeamSectionConfig;
}

export interface PublicWorkItem {
  id: string;
  title: string;
  englishTitle: string;
  category: ServiceKey;
  type: string;
  projectStage: string;
  description: string;
  image: string;
  video: string;
  platformHref: string;
  featured: boolean;
  order: number;
  href: string;
}

const defaultChapterLabels: Record<string, string> = {
  production: '聚合画布',
  teaching: '教学平台',
  novadramas: 'NOVADRAMAS',
  youth: '戏盒子',
  operations: '分销工具',
  script: '剧本大师',
  review: '审核工具',
  marketplace: '创客集市',
};

export const defaultSiteConfig: SiteConfig = {
  company: {
    name: seedCompany.name,
    shortName: seedCompany.shortName,
    english: seedCompany.english,
    tagline: seedCompany.tagline,
    vision: seedCompany.vision,
    location: seedCompany.location,
    address: seedCompany.address || '',
    email: seedCompany.email,
    phone: seedCompany.phone || '',
    wechatQr: media.wechatQr || '',
    wechatLabel: '扫码联系智帆科技',
    icp: '',
    publicSecurityFiling: '',
    footerMotto: '创意 · 技术 · 全球视野',
    summary: seedCompany.summary,
    companyPoster: media.companyPoster,
    companyPosterAlt: media.companyPosterAlt,
    companyPosterCaption: media.companyPosterCaption,
    companyVideo: media.companyVideo || '',
  },
  heroCopy: seedHeroCopy.map((item) => ({ ...item })),
  statistics: [
    { value: seedPrimaryServices.length, unit: '大', label: '业务板块' },
    { value: seedPrimaryPlatforms.length, unit: '大', label: '技术平台' },
    { value: 3, unit: '个', label: '联盟方向' },
    { value: 4, unit: '类', label: '合作通道' },
  ],
  services: seedServices.map((svc) => ({ ...svc, items: [...svc.items], details: [...svc.details] })),
  platforms: seedPlatforms.map((item) => ({
    ...item,
    chapterLabel: defaultChapterLabels[item.id] || item.title,
    href: item.href || '',
    entryLabel: item.entryLabel || '',
    parentId: item.parentId || '',
    features: [...item.features],
  })),
  cooperationChannels: seedCooperationChannels.map((item) => ({ ...item, items: [...item.items] })),
  alliance: {
    name: seedAlliance.name,
    description: seedAlliance.description,
    established: seedAlliance.established,
    foundingMembers: seedAlliance.foundingMembers,
    image: seedAlliance.image,
    directions: seedAlliance.directions.map((dir) => ({ ...dir })),
    principles: [...seedAlliance.principles],
  },
  milestonesSection: {
    title: '一起拓展创作的边界',
    lead: '从海南出发，连接人才、技术与全球内容市场。',
    networkTitle: '以海南为总部，连接全国资源',
    networkLead: '围绕校企合作、内容制作、出海渠道与技术研发，构建跨区域协作网络。',
  },
  milestones: seedMilestones.map((item, idx) => ({
    id: `milestone-${idx + 1}`,
    date: item.date,
    label: item.label,
    title: item.title,
    description: item.description,
    linkLabel: '了解产业生态',
    linkHref: '/hzhb.html',
  })),
  network: seedNetwork.map((node, idx) => ({
    id: `node-${idx + 1}`,
    region: node.region,
    locations: node.locations,
    focus: node.focus,
  })),
  teamSection: {
    eyebrow: 'CORE LEADERSHIP & TEAM',
    title: '核心团队',
    lead: '汇聚产业统筹、技术研发、软件工程、职业实训与青少年科创教育骨干，以跨领域协同能力支撑 AI 视听全产业链落地。',
    pillarsHeading: '跨领域协同，让技术与创作彼此成就',
    ctaText: '与智帆团队携手，一起拓展 AI 影像与人才培养的更多可能。',
    pillars: [
      { code: '01', title: '战略与生态统筹', english: 'STRATEGY & ECOSYSTEM', description: '围绕海南自贸港优势，连接院校、园区、创作团队与智帆出海产业联盟।' },
      { code: '02', title: '平台与软件工程', english: 'PLATFORM & ENGINEERING', description: '推进戏笙聚合与审核平台（含剧本大师、戏盒子）及发行运营系统的持续研发与工程迭代。' },
      { code: '03', title: '影视职业实训', english: 'PRO FILM TRAINING', description: '将真实 AI 短剧与影视创作流程引入课堂，支撑产教融合与项目实训。' },
      { code: '04', title: '科创教育与运营', english: 'YOUTH EDU & OPERATIONS', description: '面向青少年拓展适龄 AI 科创课程，并以稳健的组织运营保障项目交付。' },
    ],
  },
};

// Correct punctuation in pillar 01 above:
defaultSiteConfig.teamSection.pillars[0].description = '围绕海南自贸港优势，连接院校、园区、创作团队与智帆出海产业联盟。';

export const defaultWorks: PublicWorkItem[] = caseStudies.map((item, index) => ({
  id: item.id,
  title: item.title,
  englishTitle: item.englishTitle || '',
  category: item.category,
  type: item.type,
  projectStage: item.status || '',
  description: item.description,
  image: media.caseImages[item.id] || '',
  video: media.caseVideos[item.id] || '',
  platformHref: item.platformHref || '',
  featured: index < 6,
  order: (index + 1) * 10,
  href: item.href,
}));

function isPublicWorkItem(value: unknown): value is PublicWorkItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<PublicWorkItem>;
  return typeof item.id === 'string' && typeof item.title === 'string' && typeof item.type === 'string'
    && typeof item.description === 'string' && typeof item.image === 'string' && typeof item.href === 'string';
}

function mergeSiteConfig(raw: unknown): SiteConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<SiteConfig>;
  if (!src.company || typeof src.company !== 'object') return null;
  return {
    company: { ...defaultSiteConfig.company, ...src.company },
    heroCopy: Array.isArray(src.heroCopy) && src.heroCopy.length > 0 ? src.heroCopy : defaultSiteConfig.heroCopy,
    statistics: Array.isArray(src.statistics) && src.statistics.length > 0 ? src.statistics : defaultSiteConfig.statistics,
    services: Array.isArray(src.services) && src.services.length > 0 ? src.services : defaultSiteConfig.services,
    platforms: Array.isArray(src.platforms) && src.platforms.length > 0 ? src.platforms : defaultSiteConfig.platforms,
    cooperationChannels: Array.isArray(src.cooperationChannels) && src.cooperationChannels.length > 0 ? src.cooperationChannels : defaultSiteConfig.cooperationChannels,
    alliance: src.alliance && typeof src.alliance === 'object' ? { ...defaultSiteConfig.alliance, ...src.alliance } : defaultSiteConfig.alliance,
    milestonesSection: src.milestonesSection && typeof src.milestonesSection === 'object' ? { ...defaultSiteConfig.milestonesSection, ...src.milestonesSection } : defaultSiteConfig.milestonesSection,
    milestones: Array.isArray(src.milestones) ? src.milestones : defaultSiteConfig.milestones,
    network: Array.isArray(src.network) ? src.network : defaultSiteConfig.network,
    teamSection: src.teamSection && typeof src.teamSection === 'object' ? { ...defaultSiteConfig.teamSection, ...src.teamSection } : defaultSiteConfig.teamSection,
  };
}

export interface SiteDataValue {
  site: SiteConfig;
  works: PublicWorkItem[];
  worksLoaded: boolean;
  featuredWorks: PublicWorkItem[];
  services: Service[];
  primaryServices: Service[];
  primaryPlatforms: SitePlatformConfig[];
}

const SiteDataContext = createContext<SiteDataValue>({
  site: defaultSiteConfig,
  works: defaultWorks,
  worksLoaded: true,
  featuredWorks: defaultWorks.slice(0, 6),
  services: defaultSiteConfig.services,
  primaryServices: defaultSiteConfig.services.filter((svc) => !svc.parentId),
  primaryPlatforms: defaultSiteConfig.platforms.filter((item) => !item.parentId),
});

export function SiteDataProvider({ children }: { children: ReactNode }) {
  const { isEn } = useLanguage();
  const [rawSite, setSite] = useState<SiteConfig>(defaultSiteConfig);
  const [rawWorks, setWorks] = useState<PublicWorkItem[]>(defaultWorks);
  const [worksLoaded, setWorksLoaded] = useState(false);

  useEffect(() => {
    let disposed = false;
    let siteController: AbortController | undefined;
    let worksController: AbortController | undefined;

    async function loadSite() {
      siteController?.abort();
      siteController = new AbortController();
      try {
        const res = await fetch('/api/site', { cache: 'no-cache', signal: siteController.signal });
        if (!res.ok) return;
        const data = await res.json() as { site?: unknown; mediaCache?: Partial<SiteMediaCacheConfig> };
        if (!disposed && data.mediaCache) configureSiteMediaCache(data.mediaCache);
        const merged = mergeSiteConfig(data.site);
        if (!disposed && merged) setSite(merged);
      } catch {
        // Keep bundled seed when static preview has no backend.
      }
    }

    async function loadWorks() {
      worksController?.abort();
      const controller = new AbortController();
      worksController = controller;
      try {
        const res = await fetch('/api/works', { cache: 'no-cache', signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json() as { works?: unknown };
        if (!disposed && Array.isArray(data.works)) {
          const valid = data.works.filter(isPublicWorkItem).sort((a, b) => a.order - b.order);
          setWorks(valid);
        }
      } catch {
        // Keep bundled works seed when static preview has no backend.
      } finally {
        if (!disposed && !controller.signal.aborted) setWorksLoaded(true);
      }
    }

    void loadSite();
    void loadWorks();

    const refreshAll = () => {
      if (document.visibilityState === 'visible') {
        void loadSite();
        void loadWorks();
      }
    };
    document.addEventListener('visibilitychange', refreshAll);

    const siteChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('zhifan-site') : undefined;
    const worksChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('zhifan-works') : undefined;
    siteChannel?.addEventListener('message', () => { void loadSite(); });
    worksChannel?.addEventListener('message', () => { void loadWorks(); });

    return () => {
      disposed = true;
      siteController?.abort();
      worksController?.abort();
      document.removeEventListener('visibilitychange', refreshAll);
      siteChannel?.close();
      worksChannel?.close();
    };
  }, []);

  const value = useMemo<SiteDataValue>(() => {
    const site = localizeSiteConfig(rawSite, isEn);
    const works = localizeWorks(rawWorks, isEn);
    const featured = works.filter((item) => item.featured);
    return {
      site,
      works,
      worksLoaded,
      featuredWorks: featured.length > 0 ? featured : works.slice(0, 6),
      services: site.services,
      primaryServices: site.services.filter((svc) => !svc.parentId),
      primaryPlatforms: site.platforms.filter((item) => !item.parentId),
    };
  }, [rawSite, rawWorks, worksLoaded, isEn]);

  return <SiteDataContext.Provider value={value}>{children}</SiteDataContext.Provider>;
}

export function useSiteData() {
  return useContext(SiteDataContext);
}
