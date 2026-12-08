import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { caseStudies, company, platforms, services, serviceSectionHref, type Service, type ServiceKey } from '../data/site';
import { aiStageVisuals, media, referenceBanners } from '../data/media';
import { MediaImage, MediaVideo } from '../components/Media';
import { ShowcaseMedia } from '../components/ShowcaseMedia';
import { PageTabs } from '../components/PageTabs';
import { PageHero } from '../components/PageHero';
import serviceItemCopy from './work-categories.json';
import './work.css';

type Category = ServiceKey | 'all';
type Project = (typeof caseStudies)[number] & { image?: string; video?: string };
type ServiceContent = Record<string, Record<string, string>> & {
  highlights?: Record<string, Record<string, string[]>>;
};
const contentCopy = serviceItemCopy as unknown as ServiceContent;
const itemCopy = contentCopy as Record<string, Record<string, string>>;
const catalog: Project[] = caseStudies.map((item) => ({
  ...item,
  image: media.caseImages[item.id],
  video: media.caseVideos[item.id],
}));
const legacyMarketplaceItems = new Set(['剧本与分镜', '配音与后期', '创作工具']);

const aiPlatformService = services.find((item) => item.id === 'ai') as Service;

function getWorkService(category: Category) {
  if (category === 'marketplace') return { service: aiPlatformService, legacy: true, fallbackType: '创客集市' };
  if (category === 'ai') return { service: aiPlatformService, legacy: false, fallbackType: 'all' };
  return { service: services.find((item) => item.id === category), legacy: false, fallbackType: 'all' };
}

function getServiceItems(service: Service) {
  return service.id === 'ai' && !service.items.includes('创客集市') ? [...service.items, '创客集市'] : service.items;
}

function getHighlights(service: Service, selected: string) {
  const serviceHighlights = contentCopy.highlights?.[service.id];
  return serviceHighlights?.[selected] || serviceHighlights?.all || service.details;
}

function ProjectCard({ item }: { item: Project }) {
  return <a className="work-card" href={item.href}>
    <div className="work-card__image">
      {item.image && <MediaImage src={item.image} alt={`${item.title}作品海报`} loading="lazy" width="941" height="1672" />}
      <span className="work-card__overlay"><span>查看作品</span><i aria-hidden="true">↗</i></span>
      {item.video && <span className="work-card__play" aria-hidden="true">▷</span>}
    </div>
    <h3>{item.title}</h3>
    <p className="work-card__type">{item.type}{item.status ? ` · ${item.status}` : ''}</p>
  </a>;
}

function Banner({ title, english, image }: { title: string; english: string; image?: string }) {
  return <PageHero className="work-banner" title={title} english={english} image={image || ''} />;
}

function Cooperation({ title = '让好故事，连接更多可能。' }: { title?: string }) {
  return <aside className="work-cooperation">
    <div><p className="work-kicker">WORK WITH {company.english}</p><h2>{title}</h2></div>
    <a className="work-contact" href="/message.html">合作咨询 <span aria-hidden="true">↗</span></a>
  </aside>;
}

function Portfolio({ overview = false }: { overview?: boolean }) {
  const filmService = services.find((item) => item.id === 'film');

  return <section className="work-group work-portfolio" aria-labelledby="work-portfolio-heading">
    <div className="work-group__heading">
      <h2 id="work-portfolio-heading">{overview ? '代表作品' : '短剧作品'} <small>SELECTED WORK</small></h2>
      {overview && filmService ? <a className="more-link" href={serviceSectionHref(filmService.id)}>了解{filmService.shortTitle}业务 <span aria-hidden="true">→</span></a> : <span className="work-count">{catalog.length} 部短剧</span>}
    </div>
    <div className="work-grid">{catalog.map((item) => <ProjectCard key={item.id} item={item} />)}</div>
  </section>;
}

function readType(initialType?: string, fallback = 'all') {
  const url = new URL(window.location.href);
  const type = url.searchParams.get('type');
  if (type) return type;
  const aiHref = services.find((item) => item.id === 'ai')?.href;
  // A legacy marketplace render keeps its old default only while the browser
  // is still on the legacy pathname. Once history returns to the canonical AI
  // page without a query, the overview is the only valid default.
  return initialType || (url.pathname === aiHref ? 'all' : fallback);
}

function normalizeRequestedType(category: Category, type: string) {
  return category === 'marketplace' && legacyMarketplaceItems.has(type) ? '创客集市' : type;
}

function ServiceIntroduction({ service, selected }: { service: Service; selected: string }) {
  const image = media.serviceImages[service.id];
  const visualType = service.id === 'ai' && aiStageVisuals[selected] ? selected : 'all';
  const imageNote = service.id === 'ai' && aiStageVisuals[visualType] ? aiStageVisuals[visualType].caption : media.serviceImageNotes[service.id];
  const visuals = [
    { type: 'all', src: image, alt: media.serviceImageNotes[service.id] || `${service.shortTitle}业务展示`, video: undefined as string | undefined },
    ...(service.id === 'ai' ? getServiceItems(service).flatMap((type) => aiStageVisuals[type] ? [{ type, ...aiStageVisuals[type] }] : []) : []),
  ];
  const introductions = [
    { type: 'all', title: service.title, description: service.description },
    ...getServiceItems(service).map((type) => ({ type, title: type, description: itemCopy[service.id]?.[type] || itemCopy.marketplace?.[type] || service.description })),
  ];
  const highlights = getHighlights(service, selected);

  return <>
    <section className="work-service-intro" aria-labelledby="work-service-heading">
      <div className="work-service-intro__copy">
        <p className="work-kicker">{service.english}</p>
        {service.id === 'ai' && <p className="work-service-intro__context">戏笙 AI 聚合平台 · 创作工作流</p>}
        <div className="work-service-intro__summary">
          {introductions.map((introduction) => <div className="work-service-intro__variant" key={introduction.type} data-active={selected === introduction.type} aria-hidden={selected !== introduction.type}>
            <h2 id={selected === introduction.type ? 'work-service-heading' : undefined}>{introduction.title}</h2>
            <p className="work-service-intro__description">{introduction.description}</p>
          </div>)}
        </div>
        <div className="work-service-intro__links">
          <a className="more-link" href="/message.html">咨询合作 <span aria-hidden="true">↗</span></a>
          <a className="more-link" href="/platforms.html">了解技术平台 <span aria-hidden="true">→</span></a>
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
    <section className="work-capabilities" aria-label={`${selected === 'all' ? service.shortTitle : selected}亮点`}>
      <div className="work-group__heading"><h2>{selected === 'all' ? '服务内容' : '业务亮点'} <small>{selected === 'all' ? 'WHAT WE DO' : 'KEY HIGHLIGHTS'}</small></h2></div>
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
  const { service, legacy, fallbackType } = getWorkService(category);
  const itemTypes = service ? getServiceItems(service) : [];
  const [requestedType, setRequestedType] = useState(() => normalizeRequestedType(category, readType(initialType, fallbackType)));
  const selected = service && (requestedType === 'all' || itemTypes.includes(requestedType)) ? requestedType : fallbackType;
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const update = () => setRequestedType(normalizeRequestedType(category, readType(initialType, fallbackType)));
    update();
    window.addEventListener('popstate', update);
    window.addEventListener('locationchange', update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('locationchange', update);
    };
  }, [category, fallbackType, initialType]);

  useEffect(() => {
    if (!service) return;
    const title = `${selected === 'all' ? service.title : `${selected}｜${service.shortTitle}`} | ${company.shortName}`;
    const frame = window.requestAnimationFrame(() => { document.title = title; });
    return () => window.cancelAnimationFrame(frame);
  }, [selected, service]);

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
    <Banner title="代表作品" english="SELECTED WORK" image={media.innerBanner} />
    <PageTabs className="work-tabs" label="作品导航" activeKey="portfolio">
      <a href="/products_1/2.html" aria-current="page">代表作品</a>
      <a className="work-home-link" href="/">⌂ 首页</a>
    </PageTabs>
    <div className="work-content container"><Portfolio overview /><Cooperation /></div>
  </div>;

  return <div className="work-page">
    <Banner title={service.title} english={service.english} image={referenceBanners[service.id]} />
    <PageTabs className="work-tabs" label={`${service.shortTitle}服务内容`} activeKey={selected}>
      <button ref={(element) => { tabRefs.current.all = element; }} className={selected === 'all' ? 'is-active' : ''} aria-pressed={selected === 'all'} onClick={() => change('all')} onKeyDown={(event) => handleTabKeyDown(event, 'all')}>业务概览</button>
      {itemTypes.map((type) => <button ref={(element) => { tabRefs.current[type] = element; }} key={type} className={selected === type ? 'is-active' : ''} aria-pressed={selected === type} onClick={() => change(type)} onKeyDown={(event) => handleTabKeyDown(event, type)}>{type}</button>)}
      <a className="work-home-link" href="/">⌂ 首页</a>
    </PageTabs>
    <div className="work-content container">
      <div className={`work-service-content${legacy ? ' work-service-content--legacy' : ''}`} aria-live="polite" data-service={service.id} data-selected={selected}><ServiceIntroduction service={service} selected={selected} /></div>
      {category === 'film' && <Portfolio />}
      <Cooperation title={`与${company.shortName}，一起开启新的创作。`} />
    </div>
  </div>;
}

function ProjectVideo({ item }: { item: Project }) {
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
    {item.image ? <MediaImage src={item.image} alt={`${item.title}完整作品海报`} width="941" height="1672" /> : <div className="work-poster__placeholder">{item.title}</div>}
  </figure>;

  return <div className="work-player">
    <MediaVideo ref={videoRef} src={item.video} poster={item.image} controls={started || error} preload="none" showRetry={false} playsInline tabIndex={0} aria-label={`${item.title}作品视频`} onPlay={() => setStarted(true)} onError={() => setError(true)} />
    <button className="work-player__start" data-visible={showStart} onClick={play} aria-hidden={!showStart} tabIndex={showStart ? 0 : -1} disabled={!showStart} aria-label={error ? '重新播放作品视频' : '播放作品视频'}><span aria-hidden="true">▶</span><small data-visible={error} aria-hidden={!error}>重试播放</small></button>
    <p className="work-player__error" data-visible={error} role="status" aria-hidden={!error}>暂时无法播放，请点击重试。</p>
  </div>;
}

export function CasePage({ id }: { id: string }) {
  const item = catalog.find((entry) => entry.id === id);
  if (!item) return <div className="empty-page"><h1>暂未找到这个作品</h1><a className="more-link" href="/products_1/2.html">返回作品列表 →</a></div>;
  const service = services.find((entry) => entry.id === item.category);
  const related = catalog.filter((entry) => entry.id !== item.id).slice(0, 3);

  return <article className="work-detail">
    <header className="work-detail__heading container">
      <p className="work-kicker">SELECTED WORK</p>
      <h1>{item.title}</h1>
      {item.englishTitle && <p className="work-detail__english">{item.englishTitle}</p>}
    </header>
    <div className="work-detail__intro container">
      <nav className="work-breadcrumb" aria-label="当前位置"><a href="/">首页</a><span aria-hidden="true">/</span><a href="/products_1/2.html">代表作品</a><span aria-hidden="true">/</span><span aria-current="page">{item.title}</span></nav>
      <p>{item.type}{item.status ? ` · ${item.status}` : ''}</p>
    </div>
    <div className="container">
      <ProjectVideo key={item.id} item={item} />
      <div className="work-project-copy">
        <div><h2>作品信息</h2><p className="work-project-description">{item.description}</p><dl className="work-project-meta"><div><dt>作品名称</dt><dd>{item.title}</dd></div><div><dt>作品类型</dt><dd>{item.type}</dd></div>{item.status && <div><dt>项目阶段</dt><dd>{item.status}</dd></div>}</dl><div className="work-project-links">{item.platformHref && <a className="more-link" href={item.platformHref} target="_blank" rel="noopener noreferrer" aria-label="前往 NOVADRAMAS（在新窗口打开）">前往 NOVADRAMAS <span aria-hidden="true">↗</span></a>}{service && <a className="more-link" href={serviceSectionHref(service.id)}>了解{service.shortTitle}业务 <span aria-hidden="true">→</span></a>}</div></div>
        <a className="work-contact" href="/message.html">与{company.shortName}合作 <span aria-hidden="true">↗</span></a>
      </div>
    </div>
    {related.length > 0 && <section className="work-related container">
      <div className="work-group__heading"><h2>更多作品 <small>MORE WORK</small></h2><a className="more-link" href="/products_1/2.html">全部作品 →</a></div>
      <div className="work-grid work-grid--related">{related.map((entry) => <ProjectCard key={entry.id} item={entry} />)}</div>
    </section>}
  </article>;
}

export function PlatformsPage() {
  return <div className="work-page work-platforms">
    <Banner title="技术平台" english="OUR TECHNOLOGY" image={media.innerBanner} />
    <PageTabs className="work-tabs" label="平台导航" activeKey="platforms">
      <a href="#platforms" aria-current="page">平台矩阵</a>
      <a className="work-home-link" href="/">⌂ 首页</a>
    </PageTabs>
    <div className="work-content container">
      <div className="work-platforms__intro" id="platforms"><p className="work-kicker">TECHNOLOGY MATRIX</p><h2>八大自研技术平台</h2><p>连接教学、制作、发行、青少年创作、分销、交易、剧本与审核。</p></div>
      <div className="work-platform-list">
        {platforms.map((platform, index) => <section className="work-platform" id={platform.id} key={platform.id}>
          <span className="work-platform__number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <div className="work-platform__heading"><p className="work-kicker">{platform.english}</p><h2>{platform.title}</h2></div>
          <div className="work-platform__copy"><p>{platform.description}</p><ul>{platform.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>{platform.href && <a className="more-link work-platform__entry" href={platform.href} target="_blank" rel="noopener noreferrer" aria-label={`${platform.entryLabel || '进入平台'}，在新窗口打开`}><span>{platform.entryLabel || '进入平台'}</span><span aria-hidden="true">↗</span></a>}</div>
        </section>)}
      </div>
      <Cooperation title="用技术，连接每一份创意。" />
    </div>
  </div>;
}
