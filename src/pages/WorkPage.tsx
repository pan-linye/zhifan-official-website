import { useEffect, useRef, useState } from 'react';
import { caseStudies, company, platforms, services, type Service, type ServiceKey } from '../data/site';
import { media, referenceBanners } from '../data/media';
import { MediaImage, MediaVideo } from '../components/Media';
import { PageTabs } from '../components/PageTabs';
import { PageHero } from '../components/PageHero';
import serviceItemCopy from './work-categories.json';
import './work.css';

type Category = ServiceKey | 'all';
type Project = (typeof caseStudies)[number] & { image?: string; video?: string };
const itemCopy: Record<string, Record<string, string>> = serviceItemCopy;
const catalog: Project[] = caseStudies.map((item) => ({
  ...item,
  image: media.caseImages[item.id],
  video: media.caseVideos[item.id],
}));
const aiStageVisuals: Record<string, { src: string; alt: string }> = {
  '剧本拆解': { src: '/company/ai-stages/script.webp', alt: 'AI 创作画布中的前期组织与文本参考节点' },
  '资产生成': { src: '/company/ai-stages/assets.webp', alt: 'AI 创作画布中的角色与场景资产区域' },
  '分镜制作': { src: '/company/ai-stages/storyboard.webp', alt: 'AI 创作画布中的分镜设计区域' },
  '视频与后期': { src: '/company/ai-stages/post.webp', alt: 'AI 创作画布中的音轨与生成视频节点' },
};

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
      <h2 id="work-portfolio-heading">{overview ? '代表作品' : 'AI 短剧作品'} <small>SELECTED WORK</small></h2>
      {overview && filmService ? <a className="more-link" href={filmService.href}>了解{filmService.shortTitle}业务 <span aria-hidden="true">→</span></a> : <span className="work-count">{catalog.length} 部 AI 短剧</span>}
    </div>
    <div className="work-grid">{catalog.map((item) => <ProjectCard key={item.id} item={item} />)}</div>
  </section>;
}

function readType(initialType?: string) {
  return new URLSearchParams(window.location.search).get('type') || initialType || 'all';
}

function ServiceIntroduction({ service, selected }: { service: Service; selected: string }) {
  const image = media.serviceImages[service.id];
  const visualType = service.id === 'ai' && aiStageVisuals[selected] ? selected : 'all';
  const visuals = [
    { type: 'all', src: image, alt: media.serviceImageNotes[service.id] || `${service.shortTitle}业务展示` },
    ...(service.id === 'ai' ? service.items.flatMap((type) => aiStageVisuals[type] ? [{ type, ...aiStageVisuals[type] }] : []) : []),
  ];
  const introductions = [
    { type: 'all', title: service.title, description: service.description },
    ...service.items.map((type) => ({ type, title: type, description: itemCopy[service.id]?.[type] || service.description })),
  ];

  return <>
    <section className="work-service-intro" aria-labelledby="work-service-heading">
      <div className="work-service-intro__copy">
        <p className="work-kicker">{service.english}</p>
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
            <MediaImage src={visual.src} alt={visual.alt} width="960" height="640" loading={service.id === 'ai' ? 'eager' : 'lazy'} loadWhen={visualType === visual.type} />
          </div>)}
        </div>
        {media.serviceImageNotes[service.id] && <figcaption>{media.serviceImageNotes[service.id]}</figcaption>}
      </figure>}
    </section>
    <section className="work-capabilities" aria-label={`${service.shortTitle}服务内容`}>
      <div className="work-group__heading"><h2>服务内容 <small>WHAT WE DO</small></h2></div>
      <div className="work-capabilities__list">
        {service.details.map((detail, index) => <div className="work-capability" key={detail}>
          <span className="work-capability__number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <p>{detail}</p>
        </div>)}
      </div>
    </section>
  </>;
}

export function ServicePage({ category = 'all', initialType }: { category?: Category; initialType?: string }) {
  const [requestedType, setRequestedType] = useState(() => readType(initialType));
  const service = services.find((item) => item.id === category);
  const selected = service?.items.includes(requestedType) ? requestedType : 'all';

  useEffect(() => {
    const update = () => setRequestedType(readType(initialType));
    update();
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, [category, initialType]);

  function change(type: string) {
    if (selected === type) return;
    const params = new URLSearchParams(window.location.search);
    params.delete('page');
    if (type === 'all') params.delete('type');
    else params.set('type', type);
    const canonical = service?.href || '/products_1/2.html';
    window.history.pushState({}, '', `${canonical}${params.size ? `?${params}` : ''}`);
    setRequestedType(type);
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
      <button className={selected === 'all' ? 'is-active' : ''} aria-pressed={selected === 'all'} onClick={() => change('all')}>业务概览</button>
      {service.items.map((type) => <button key={type} className={selected === type ? 'is-active' : ''} aria-pressed={selected === type} onClick={() => change(type)}>{type}</button>)}
      <a className="work-home-link" href="/">⌂ 首页</a>
    </PageTabs>
    <div className="work-content container">
      <div className="work-service-content" aria-live="polite"><ServiceIntroduction service={service} selected={selected} /></div>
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
    <Banner title={item.title} english="SELECTED WORK" image={referenceBanners.film} />
    <div className="work-detail__intro container">
      <nav className="work-breadcrumb" aria-label="当前位置"><a href="/">首页</a><span aria-hidden="true">/</span><a href="/products_1/2.html">代表作品</a><span aria-hidden="true">/</span><span aria-current="page">{item.title}</span></nav>
      <p>{item.type}{item.status ? ` · ${item.status}` : ''}</p>
    </div>
    <div className="container">
      <ProjectVideo key={item.id} item={item} />
      <div className="work-project-copy">
        <div><h2>作品信息</h2><dl className="work-project-meta"><div><dt>作品名称</dt><dd>{item.title}</dd></div><div><dt>作品类型</dt><dd>{item.type}</dd></div>{item.status && <div><dt>项目阶段</dt><dd>{item.status}</dd></div>}</dl>{service && <a className="more-link" href={service.href}>了解{service.shortTitle}业务 <span aria-hidden="true">→</span></a>}</div>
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
