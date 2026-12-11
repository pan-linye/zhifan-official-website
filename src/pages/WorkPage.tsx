import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { serviceSectionHref, type Service, type ServiceKey } from '../data/site';
import { useSiteData, type PublicWorkItem } from '../data/SiteDataContext';
import { aiStageVisuals, media, referenceBanners } from '../data/media';
import { MediaImage, MediaVideo } from '../components/Media';
import { ShowcaseMedia } from '../components/ShowcaseMedia';
import { PageTabs } from '../components/PageTabs';
import { PageHero } from '../components/PageHero';
import { useLanguage } from '../i18n/LanguageContext';
import { aiStageCaptionsEn, serviceImageNotesEn, toCanonicalZhServiceItem, trText, workCategoriesEn } from '../i18n/translations';
import serviceItemCopy from './work-categories.json';
import './work.css';

type Category = ServiceKey | 'all';
type Project = PublicWorkItem;
type ServiceContent = Record<string, Record<string, string>> & {
  highlights?: Record<string, Record<string, string[]>>;
};
const contentCopy = serviceItemCopy as unknown as ServiceContent;
const itemCopy = contentCopy as Record<string, Record<string, string>>;
const legacyMarketplaceItems = new Set(['剧本与分镜', '配音与后期', '创作工具', 'Scripts & Storyboards', 'Voice & Post', 'Creative Tools']);

function getWorkService(category: Category, servicesList: Service[]) {
  const aiPlatformService = servicesList.find((item) => item.id === 'ai') as Service;
  if (category === 'marketplace') return { service: aiPlatformService, legacy: true, fallbackType: '创客集市' };
  if (category === 'ai') return { service: aiPlatformService, legacy: false, fallbackType: 'all' };
  return { service: servicesList.find((item) => item.id === category), legacy: false, fallbackType: 'all' };
}

function getServiceCanonicalItems(service: Service): string[] {
  const canonical = service.items.map(toCanonicalZhServiceItem);
  return service.id === 'ai' && !canonical.includes('创客集市') ? [...canonical, '创客集市'] : canonical;
}

function getHighlights(service: Service, selectedZh: string, isEn: boolean) {
  if (isEn) {
    const enHighlights = workCategoriesEn.highlights[service.id];
    return enHighlights?.[selectedZh] || enHighlights?.all || service.details;
  }
  const serviceHighlights = contentCopy.highlights?.[service.id];
  return serviceHighlights?.[selectedZh] || serviceHighlights?.all || service.details;
}

function ProjectCard({ item }: { item: Project }) {
  const { pick } = useLanguage();
  return <a className="work-card" href={item.href}>
    <div className="work-card__image">
      {item.image && <MediaImage src={item.image} alt={pick(`${item.title}作品海报`, `${item.title} poster`)} loading="lazy" width="941" height="1672" />}
      <span className="work-card__overlay"><span>{pick('查看作品', 'View Work')}</span><i aria-hidden="true">↗</i></span>
      {item.video && <span className="work-card__play" aria-hidden="true">▷</span>}
    </div>
    <h3>{item.title}</h3>
    <p className="work-card__type">{item.type}{item.projectStage ? ` · ${item.projectStage}` : ''}</p>
  </a>;
}

function Banner({ title, english, image }: { title: string; english: string; image?: string }) {
  return <PageHero className="work-banner" title={title} english={english} image={image || ''} />;
}

function Cooperation({ title }: { title?: string }) {
  const { pick } = useLanguage();
  const { site } = useSiteData();
  const heading = title ?? pick('让好故事，连接更多可能。', 'Where Great Stories Connect to New Possibilities.');
  return <aside className="work-cooperation">
    <div><p className="work-kicker">WORK WITH {site.company.english}</p><h2>{heading}</h2></div>
    <a className="work-contact" href="/message.html">{pick('合作咨询', 'Start a Conversation')} <span aria-hidden="true">↗</span></a>
  </aside>;
}

function Portfolio({ overview = false }: { overview?: boolean }) {
  const { pick } = useLanguage();
  const { works, services } = useSiteData();
  const filmService = services.find((item) => item.id === 'film');

  return <section className="work-group work-portfolio" aria-labelledby="work-portfolio-heading">
    <div className="work-group__heading">
      <div><p className="work-kicker">SELECTED WORK</p><h2 id="work-portfolio-heading">{overview ? pick('代表作品', 'Selected Works') : pick('短剧作品', 'Short Dramas')}</h2></div>
      {overview && filmService ? <a className="more-link" href={serviceSectionHref(filmService.id)}>{pick(`了解${filmService.shortTitle}业务`, `Explore ${filmService.shortTitle}`)} <span aria-hidden="true">→</span></a> : <span className="work-count">{pick(`${works.length} 部作品`, `${works.length} Titles`)}</span>}
    </div>
    <div className="work-grid">{works.map((item) => <ProjectCard key={item.id} item={item} />)}</div>
  </section>;
}

function readType(servicesList: Service[], initialType?: string, fallback = 'all') {
  const url = new URL(window.location.href);
  const type = url.searchParams.get('type');
  if (type) return toCanonicalZhServiceItem(type);
  const aiHref = servicesList.find((item) => item.id === 'ai')?.href;
  return toCanonicalZhServiceItem(initialType || (url.pathname === aiHref ? 'all' : fallback));
}

function normalizeRequestedType(category: Category, type: string) {
  const canonical = toCanonicalZhServiceItem(type);
  return category === 'marketplace' && legacyMarketplaceItems.has(canonical) ? '创客集市' : canonical;
}

function ServiceIntroduction({ service, selected }: { service: Service; selected: string }) {
  const { isEn, pick } = useLanguage();
  const image = media.serviceImages[service.id];
  const canonicalItems = getServiceCanonicalItems(service);
  const visualType = service.id === 'ai' && aiStageVisuals[selected] ? selected : 'all';
  const baseNote = isEn ? serviceImageNotesEn[service.id] : media.serviceImageNotes[service.id];
  const imageNote = service.id === 'ai' && aiStageVisuals[visualType]
    ? (isEn ? aiStageCaptionsEn[visualType]?.caption : aiStageVisuals[visualType].caption)
    : baseNote;
  const visuals = [
    { type: 'all', src: image, alt: baseNote || pick(`${service.shortTitle}业务展示`, `${service.shortTitle} showcase`), video: undefined as string | undefined },
    ...(service.id === 'ai' ? canonicalItems.flatMap((type) => aiStageVisuals[type] ? [{
      type,
      ...aiStageVisuals[type],
      ...(isEn && aiStageCaptionsEn[type] ? aiStageCaptionsEn[type] : {}),
    }] : []) : []),
  ];
  const introductions = [
    { type: 'all', title: service.title, description: service.description },
    ...canonicalItems.map((zhType) => ({
      type: zhType,
      title: isEn ? trText(zhType) : zhType,
      description: isEn
        ? (workCategoriesEn.descriptions[service.id]?.[zhType] || workCategoriesEn.descriptions.ai?.[zhType] || service.description)
        : (itemCopy[service.id]?.[zhType] || itemCopy.marketplace?.[zhType] || service.description),
    })),
  ];
  const highlights = getHighlights(service, selected, isEn);
  const selectedLabel = selected === 'all' ? service.shortTitle : (isEn ? trText(selected) : selected);

  return <>
    <section className="work-service-intro" aria-labelledby="work-service-heading">
      <div className="work-service-intro__copy">
        <div className="work-service-intro__summary">
          {introductions.map((introduction) => <div className="work-service-intro__variant" key={introduction.type} data-active={selected === introduction.type} aria-hidden={selected !== introduction.type}>
            <h2 id={selected === introduction.type ? 'work-service-heading' : undefined}>{introduction.title}</h2>
            <p className="work-kicker work-service-intro__english">{service.english}</p>
            {service.id === 'ai' && <p className="work-service-intro__context">{pick('戏笙 AI 聚合平台 · 创作工作流', 'Xisheng AI Creation Platform · Production Workflow')}</p>}
            <p className="work-service-intro__description">{introduction.description}</p>
          </div>)}
        </div>
        <div className="work-service-intro__links">
          <a className="more-link" href="/message.html">{pick('咨询合作', 'Inquire')} <span aria-hidden="true">↗</span></a>
          <a className="more-link" href="/platforms.html">{pick('了解技术平台', 'Explore Platforms')} <span aria-hidden="true">→</span></a>
        </div>
      </div>
      {image && <figure className="work-service-intro__visual">
        <div className="work-service-intro__visual-stack">
          {visuals.map((visual) => <div className="work-service-intro__visual-layer" key={visual.type} data-active={visualType === visual.type} aria-hidden={visualType !== visual.type} inert={visualType !== visual.type}>
            <ShowcaseMedia src={visual.src} alt={visual.alt} video={visual.video} width={960} height={640} active={visualType === visual.type} />
          </div>)}
        </div>
        {imageNote && <figcaption>{imageNote}</figcaption>}
      </figure>}
    </section>
    <section className="work-capabilities" aria-label={pick(`${selectedLabel}亮点`, `${selectedLabel} highlights`)}>
      <div className="work-group__heading"><div><p className="work-kicker">{selected === 'all' ? 'WHAT WE DO' : 'KEY HIGHLIGHTS'}</p><h2>{selected === 'all' ? pick('服务内容', 'What We Do') : pick('业务亮点', 'Key Highlights')}</h2></div></div>
      <div className="work-capabilities__list">
        {highlights.map((detail, index) => <div className="work-capability" key={detail}>
          <span className="work-capability__number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <p>{detail}</p>
        </div>)}
      </div>
    </section>
  </>;
}

export function ServicePage({ category = 'all', initialType }: { category?: Category; initialType?: string }) {
  const { isEn, pick } = useLanguage();
  const { site, services } = useSiteData();
  const { service, legacy, fallbackType } = getWorkService(category, services);
  const itemTypes = service ? getServiceCanonicalItems(service) : [];
  const [requestedType, setRequestedType] = useState(() => normalizeRequestedType(category, readType(services, initialType, fallbackType)));
  const selected = service && (requestedType === 'all' || itemTypes.includes(requestedType)) ? requestedType : fallbackType;
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const update = () => setRequestedType(normalizeRequestedType(category, readType(services, initialType, fallbackType)));
    update();
    window.addEventListener('popstate', update);
    window.addEventListener('locationchange', update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('locationchange', update);
    };
  }, [category, fallbackType, initialType, services]);

  useEffect(() => {
    if (!service) return;
    const selectedLabel = selected === 'all' ? '' : (isEn ? trText(selected) : selected);
    const title = `${selected === 'all' ? service.title : `${selectedLabel} · ${service.shortTitle}`} | ${site.company.shortName}`;
    const frame = window.requestAnimationFrame(() => { document.title = title; });
    return () => window.cancelAnimationFrame(frame);
  }, [selected, service, site.company.shortName, isEn]);

  function change(type: string) {
    if (selected === type) return;
    const params = new URLSearchParams(window.location.search);
    params.delete('page');
    if (type === 'all') params.delete('type');
    else params.set('type', type);
    const canonical = service?.href || '/products_1/2.html';
    window.history.pushState({ workType: type }, '', `${canonical}${params.size ? `?${params}` : ''}`);
    setRequestedType(type);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, type: string) {
    if (!service || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = ['all', ...itemTypes];
    const current = tabs.indexOf(type);
    const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + direction + tabs.length) % tabs.length;
    const next = tabs[nextIndex];
    tabRefs.current[next]?.focus({ preventScroll: true });
    change(next);
  }

  if (!service) return <div className="work-page">
    <Banner title={pick('代表作品', 'Selected Works')} english="SELECTED WORK" image={media.innerBanner} />
    <PageTabs className="work-tabs" label={pick('作品导航', 'Works navigation')} activeKey="portfolio">
      <a href="/products_1/2.html" aria-current="page">{pick('代表作品', 'Selected Works')}</a>
      <a className="work-home-link" href="/">⌂ {pick('首页', 'Home')}</a>
    </PageTabs>
    <div className="work-content container"><Portfolio overview /><Cooperation /></div>
  </div>;

  return <div className="work-page">
    <Banner title={service.title} english={service.english} image={referenceBanners[service.id]} />
    <PageTabs className="work-tabs" label={pick(`${service.shortTitle}服务内容`, `${service.shortTitle} sections`)} activeKey={selected}>
      <button ref={(element) => { tabRefs.current.all = element; }} className={selected === 'all' ? 'is-active' : ''} aria-pressed={selected === 'all'} onClick={() => change('all')} onKeyDown={(event) => handleTabKeyDown(event, 'all')}>{pick('业务概览', 'Overview')}</button>
      {itemTypes.map((type) => <button ref={(element) => { tabRefs.current[type] = element; }} key={type} className={selected === type ? 'is-active' : ''} aria-pressed={selected === type} onClick={() => change(type)} onKeyDown={(event) => handleTabKeyDown(event, type)}>{isEn ? trText(type) : type}</button>)}
      <a className="work-home-link" href="/">⌂ {pick('首页', 'Home')}</a>
    </PageTabs>
    <div className="work-content container">
      <div className={`work-service-content${legacy ? ' work-service-content--legacy' : ''}`} aria-live="polite" data-service={service.id} data-selected={selected}><ServiceIntroduction service={service} selected={selected} /></div>
      {category === 'film' && <Portfolio />}
      <Cooperation title={pick(`与${site.company.shortName}，一起开启新的创作。`, `Start Your Next Creative Project with ${site.company.shortName}.`)} />
    </div>
  </div>;
}

function ProjectVideo({ item }: { item: Project }) {
  const { pick } = useLanguage();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState(false);
  const showStart = !started || error;

  function play() {
    const video = videoRef.current;
    if (!video) return;
    if (error) { setError(false); video.load(); }
    void video.play().then(() => { setStarted(true); video.focus({ preventScroll: true }); }).catch(() => setError(true));
  }

  if (!item.video) return <figure className="work-poster">
    {item.image ? <MediaImage src={item.image} alt={pick(`${item.title}完整作品海报`, `${item.title} full poster`)} width="941" height="1672" /> : <div className="work-poster__placeholder">{item.title}</div>}
  </figure>;

  return <div className="work-player">
    <MediaVideo ref={videoRef} src={item.video} poster={item.image} controls={started || error} preload="none" showRetry={false} playsInline tabIndex={0} aria-label={pick(`${item.title}作品视频`, `${item.title} video`)} onPlay={() => setStarted(true)} onError={() => setError(true)} />
    <button className="work-player__start" data-visible={showStart} onClick={play} aria-hidden={!showStart} tabIndex={showStart ? 0 : -1} disabled={!showStart} aria-label={error ? pick('重新播放作品视频', 'Replay video') : pick('播放作品视频', 'Play video')}><span aria-hidden="true">▶</span><small data-visible={error} aria-hidden={!error}>{pick('重试播放', 'Retry')}</small></button>
    <p className="work-player__error" data-visible={error} role="status" aria-hidden={!error}>{pick('暂时无法播放，请点击重试。', 'Playback unavailable. Click to retry.')}</p>
  </div>;
}

export function CasePage({ id }: { id: string }) {
  const { pick } = useLanguage();
  const { site, works, worksLoaded, services } = useSiteData();
  const item = works.find((entry) => entry.id === id);
  if (!item && !worksLoaded) return <div className="work-detail" aria-busy="true" />;
  if (!item) return <div className="empty-page"><h1>{pick('暂未找到这个作品', 'Work Not Found')}</h1><a className="more-link" href="/products_1/2.html">{pick('返回作品列表 →', 'Back to Selected Works →')}</a></div>;
  const service = services.find((entry) => entry.id === item.category);
  const related = works.filter((entry) => entry.id !== item.id).slice(0, 3);

  return <article className="work-detail">
    <header className="work-detail__heading container">
      <p className="work-kicker">SELECTED WORK</p>
      <h1>{item.title}</h1>
      {item.englishTitle && <p className="work-detail__english">{item.englishTitle}</p>}
    </header>
    <div className="work-detail__intro container">
      <nav className="work-breadcrumb" aria-label={pick('当前位置', 'Breadcrumb')}><a href="/">{pick('首页', 'Home')}</a><span aria-hidden="true">/</span><a href="/products_1/2.html">{pick('代表作品', 'Selected Works')}</a><span aria-hidden="true">/</span><span aria-current="page">{item.title}</span></nav>
      <p>{item.type}{item.projectStage ? ` · ${item.projectStage}` : ''}</p>
    </div>
    <div className="container">
      <ProjectVideo key={item.id} item={item} />
      <div className="work-project-copy">
        <div><h2>{pick('作品信息', 'About the Work')}</h2><p className="work-project-description">{item.description}</p><dl className="work-project-meta"><div><dt>{pick('作品名称', 'Title')}</dt><dd>{item.title}</dd></div><div><dt>{pick('作品类型', 'Format')}</dt><dd>{item.type}</dd></div>{item.projectStage && <div><dt>{pick('项目阶段', 'Stage')}</dt><dd>{item.projectStage}</dd></div>}</dl><div className="work-project-links">{item.platformHref && <a className="more-link" href={item.platformHref} target="_blank" rel="noopener noreferrer" aria-label={pick('前往播放平台（在新窗口打开）', 'Watch on streaming platform (opens in a new tab)')}>{pick('前往观看 / 平台详情', 'Watch on NOVADRAMAS')} <span aria-hidden="true">↗</span></a>}{service && <a className="more-link" href={serviceSectionHref(service.id)}>{pick(`了解${service.shortTitle}业务`, `Explore ${service.shortTitle}`)} <span aria-hidden="true">→</span></a>}</div></div>
        <a className="work-contact" href="/message.html">{pick(`与${site.company.shortName}合作`, `Partner with ${site.company.shortName}`)} <span aria-hidden="true">↗</span></a>
      </div>
    </div>
    {related.length > 0 && <section className="work-related container">
      <div className="work-group__heading"><div><p className="work-kicker">MORE WORK</p><h2>{pick('更多作品', 'More Works')}</h2></div><a className="more-link" href="/products_1/2.html">{pick('全部作品 →', 'All Works →')}</a></div>
      <div className="work-grid work-grid--related">{related.map((entry) => <ProjectCard key={entry.id} item={entry} />)}</div>
    </section>}
  </article>;
}

export function PlatformsPage() {
  const { pick } = useLanguage();
  const { site } = useSiteData();
  const { platforms } = site;
  return <div className="work-page work-platforms">
    <Banner title={pick('技术平台', 'Tech Platforms')} english="OUR TECHNOLOGY" image={media.innerBanner} />
    <PageTabs className="work-tabs" label={pick('平台导航', 'Platforms navigation')} activeKey="platforms">
      <a href="#platforms" aria-current="page">{pick('平台矩阵', 'Platform Matrix')}</a>
      <a className="work-home-link" href="/">⌂ {pick('首页', 'Home')}</a>
    </PageTabs>
    <div className="work-content container">
      <div className="work-platforms__intro" id="platforms"><p className="work-kicker">TECHNOLOGY MATRIX</p><h2>{pick('自研技术平台矩阵', 'Proprietary Technology Matrix')}</h2><p>{pick('连接教学、制作、发行、青少年创作、分销、交易、剧本与审核。', 'Connecting teaching, production, distribution, youth creation, operations, marketplace, screenwriting, and review.')}</p></div>
      <div className="work-platform-list">
        {platforms.map((platform, index) => <section className="work-platform" id={platform.id} key={platform.id}>
          <span className="work-platform__number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <div className="work-platform__heading"><p className="work-kicker">{platform.english}</p><h2>{platform.title}</h2></div>
          <div className="work-platform__copy"><p>{platform.description}</p><ul>{platform.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>{platform.href && <a className="more-link work-platform__entry" href={platform.href} target="_blank" rel="noopener noreferrer" aria-label={pick(`${platform.entryLabel || '进入平台'}，在新窗口打开`, `${platform.entryLabel || 'Open Platform'}, opens in a new tab`)}><span>{platform.entryLabel || pick('进入平台', 'Open Platform')}</span><span aria-hidden="true">↗</span></a>}</div>
        </section>)}
      </div>
      <Cooperation title={pick('用技术，连接每一份创意。', 'Connecting Every Creative Idea Through Technology.')} />
    </div>
  </div>;
}
