import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { platforms, primaryPlatforms, type Platform } from '../../data/site';
import { aiStageVisuals, canvasShowcase, media, platformFeatureVisuals, type ShowcaseVisual } from '../../data/media';
import { ShowcaseMedia } from '../../components/ShowcaseMedia';
import { PageTabs } from '../../components/PageTabs';
import { useMotionPreference } from '../../components/MotionPreference';
import { creationFeatures, marketplaceEntries, type CreationFeatureKey } from './platform-content';
import { ProductDiagram } from './ProductDiagram';
import { ReviewAnimation } from './ReviewAnimation';
import './platforms.css';

type PlatformShowcaseProps = { variant?: 'page' | 'home' };

// The marketplace is part of production, never an eighth navigation chapter.
const productionFirstPlatforms = [
  ...primaryPlatforms.filter((platform) => platform.id === 'production'),
  ...primaryPlatforms.filter((platform) => platform.id !== 'production'),
];
const availablePlatforms = productionFirstPlatforms.filter((platform) => Boolean(platform.href));
const upcomingPlatforms = productionFirstPlatforms.filter((platform) => !platform.href);
const showcasePlatforms = [...availablePlatforms, ...upcomingPlatforms];
const production = showcasePlatforms.find((platform) => platform.id === 'production')!;
const marketplace = platforms.find((platform) => platform.id === 'marketplace');
const chapterLabels: Record<string, string> = {
  production: '聚合画布', teaching: '教学平台', novadramas: 'NOVADRAMAS', youth: '戏盒子',
  operations: '分销工具', script: '剧本大师', review: '审核工具',
};
const generatedResults = [canvasShowcase[1], aiStageVisuals['视频与后期']];

function platformFromHash() {
  const hash = window.location.hash.slice(1);
  if (hash === 'marketplace') return 'production';
  return showcasePlatforms.some((platform) => platform.id === hash) ? hash : production.id;
}

function PlatformEntry({ platform }: { platform: Platform }) {
  if (!platform.href) return null;
  return <a className="platform-editorial__entry" href={platform.href} target="_blank" rel="noopener noreferrer">
    {platform.entryLabel || '进入平台'}<span aria-hidden="true">↗</span><span className="platform-editorial__sr-only">（在新窗口打开）</span>
  </a>;
}

function ProductIntro({ platform, uid }: { platform: Platform; uid: string }) {
  return <header className="platform-editorial__product-name">
    <h3 id={`${uid}-${platform.id}-heading`}>{platform.title}</h3>
    <p className="platform-editorial__product-english">{platform.english}</p>
    <p className="platform-editorial__summary">{platform.description}</p>
    <PlatformEntry platform={platform} />
  </header>;
}

function ProductVisual({ visual, active = true, result = false, captioned = true }: { visual: ShowcaseVisual; active?: boolean; result?: boolean; captioned?: boolean }) {
  return <figure className={`platform-editorial__visual${result ? ' platform-editorial__visual--result' : ''}`}>
    <ShowcaseMedia className="platform-editorial__image" src={visual.src} alt={visual.alt} video={visual.video} active={active} width={1600} height={result ? 900 : 1000} />
    {captioned && <figcaption>{visual.caption}</figcaption>}
  </figure>;
}

function CreationFeatures({ uid }: { uid: string }) {
  const [activeFeature, setActiveFeature] = useState<CreationFeatureKey>('nodes');
  const tabs = useRef<HTMLDivElement>(null);

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    if (event.key === 'ArrowRight') next = (index + 1) % creationFeatures.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + creationFeatures.length) % creationFeatures.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = creationFeatures.length - 1;
    else return;
    event.preventDefault();
    setActiveFeature(creationFeatures[next].id);
    tabs.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus({ preventScroll: true });
  }

  return <div className="platform-editorial__creation">
    <div ref={tabs} className="platform-editorial__feature-tabs" role="tablist" aria-label="聚合平台功能">
      {creationFeatures.map((feature, index) => <button key={feature.id} type="button" role="tab" id={`${uid}-feature-${feature.id}`} aria-controls={`${uid}-panel-${feature.id}`} aria-selected={activeFeature === feature.id} tabIndex={activeFeature === feature.id ? 0 : -1} onClick={() => setActiveFeature(feature.id)} onKeyDown={(event) => moveTab(event, index)}>
        {feature.label}
      </button>)}
    </div>
    <div className="platform-editorial__feature-panels">
      {creationFeatures.map((feature) => {
        const active = activeFeature === feature.id;
        const visual = platformFeatureVisuals[feature.id];
        return <div key={feature.id} className="platform-editorial__feature-panel" role="tabpanel" id={`${uid}-panel-${feature.id}`} aria-labelledby={`${uid}-feature-${feature.id}`} aria-hidden={!active} inert={!active} tabIndex={active ? 0 : -1} data-active={active}>
          <ProductVisual visual={visual} active={active} captioned={false} />
        </div>;
      })}
    </div>
  </div>;
}

function ProductionProduct({ uid }: { uid: string }) {
  return <div className="platform-editorial__product" data-platform-reveal="pending">
    <ProductIntro platform={production} uid={uid} />
    <div className="platform-editorial__product-detail">
      <CreationFeatures uid={uid} />
      <div className="platform-editorial__results">
        <h4 className="platform-editorial__detail-label">AI 生成结果示例</h4>
        <div className="platform-editorial__result-grid">{generatedResults.map((visual) => <ProductVisual key={visual.src} visual={visual} result />)}</div>
      </div>
      {marketplace && <section id="marketplace" className="platform-editorial__marketplace" aria-labelledby={`${uid}-marketplace-heading`}>
        <h4 className="platform-editorial__detail-label" id={`${uid}-marketplace-heading`}>{marketplace.title}<span>聚合平台内</span></h4>
        <ul className="platform-editorial__market-links">{marketplaceEntries.map((entry) => <li key={entry.path}>
          <a href={production.href ? new URL(entry.path, production.href).href : '#marketplace'} target={production.href ? '_blank' : undefined} rel={production.href ? 'noopener noreferrer' : undefined}><span className="platform-editorial__market-title">{entry.title}<span aria-hidden="true">↗</span></span><span className="platform-editorial__market-description">{entry.description}</span><span className="platform-editorial__sr-only">（在新窗口打开）</span></a>
        </li>)}</ul>
      </section>}
    </div>
  </div>;
}

function SupportingProduct({ platform, uid }: { platform: Platform; uid: string }) {
  const visual = platform.id === 'novadramas'
    ? { src: media.serviceImages.distribution, alt: 'NOVADRAMAS 精选片库的真实页面', caption: 'NOVADRAMAS · 真实片库' }
    : undefined;
  return <div className="platform-editorial__product" data-platform-reveal="pending">
    <ProductIntro platform={platform} uid={uid} />
    <div className="platform-editorial__product-detail">{platform.id === 'review' ? <ReviewAnimation /> : visual ? <ProductVisual visual={visual} /> : <ProductDiagram product={platform.id} />}</div>
  </div>;
}

function ComingSoonProduct({ platform, uid }: { platform: Platform; uid: string }) {
  return <div className="platform-editorial__product platform-editorial__product--coming-soon" data-platform-reveal="pending">
    <div className="platform-editorial__product-name"><h3 id={`${uid}-${platform.id}-heading`}>{platform.title}</h3><p className="platform-editorial__product-english">{platform.english}</p></div>
    <p className="platform-editorial__coming-soon">敬请期待</p>
  </div>;
}

function HomePreview() {
  const visual = platformFeatureVisuals.nodes;
  return <div className="platform-editorial__home-preview" data-has-visual={Boolean(visual)} data-platform-reveal="pending">
    {visual && <ProductVisual visual={visual} />}
    <div className="platform-editorial__home-copy"><p className="platform-editorial__eyebrow">{production.title}</p><h3>把想法与素材，<br />连成创作。</h3><p className="platform-editorial__summary">从镜头说明到参考控制，在画布中组织图像与视频创作。</p><ul className="platform-editorial__home-features"><li>节点创作</li><li>模型与参考</li><li>任务管理</li></ul><a className="platform-editorial__entry" href="/platforms.html#production">探索技术平台<span aria-hidden="true">→</span></a></div>
  </div>;
}

export function PlatformShowcase({ variant = 'page' }: PlatformShowcaseProps) {
  const { reduced, performance } = useMotionPreference();
  const uid = useId().replace(/:/g, '');
  const [activeId, setActiveId] = useState(platformFromHash);
  const section = useRef<HTMLElement>(null);
  const isHome = variant === 'home';

  useLayoutEffect(() => {
    const element = section.current;
    if (!element) return;
    const targets = Array.from(element.querySelectorAll<HTMLElement>('[data-platform-reveal]'));
    if (reduced) {
      targets.forEach((target) => { target.dataset.platformReveal = 'done'; });
      return;
    }
    const syncVisibility = () => { element.dataset.platformHidden = String(document.hidden); };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const target = entry.target as HTMLElement;
        target.dataset.platformVisible = String(entry.isIntersecting);
        if (entry.isIntersecting && target.dataset.platformReveal === 'pending') target.dataset.platformReveal = 'playing';
      });
    }, { threshold: .12, rootMargin: '0px 0px -24px 0px' });
    const finish = (event: AnimationEvent) => {
      const target = event.target;
      if (event.animationName !== 'platform-editorial-enter' || !(target instanceof HTMLElement)) return;
      target.dataset.platformReveal = 'done';
      observer.unobserve(target);
    };
    targets.filter((target) => target.dataset.platformReveal !== 'done').forEach((target) => observer.observe(target));
    syncVisibility();
    element.addEventListener('animationend', finish);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      observer.disconnect();
      element.removeEventListener('animationend', finish);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [reduced]);

  useEffect(() => {
    if (isHome) return;
    const element = section.current;
    if (!element) return;
    const targets = Array.from(element.querySelectorAll<HTMLElement>('[data-platform-section]'));
    if (!targets.length) return;
    const visible = new Set<string>();
    let observer: IntersectionObserver;
    let refreshFrame = 0;
    let settleTimer = 0;
    const lastVisibleAtPageEnd = () => {
      const root = document.scrollingElement || document.documentElement;
      if (root.scrollHeight - root.clientHeight - root.scrollTop > 2) return;
      const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
      for (let index = targets.length - 1; index >= 0; index -= 1) {
        const bounds = targets[index].getBoundingClientRect();
        if (bounds.top < window.innerHeight && bounds.bottom > headerHeight) return targets[index];
      }
    };
    const selectCurrent = () => {
      const current = lastVisibleAtPageEnd() || targets.find((target) => visible.has(target.id));
      if (current) setActiveId(current.id);
    };
    const settleScroll = () => {
      clearTimeout(settleTimer);
      // One resting-position read also handles scrolls that cross no IO boundary.
      settleTimer = window.setTimeout(() => { settleTimer = 0; selectCurrent(); }, 120);
    };
    const refresh = () => {
      observer.takeRecords();
      observer.disconnect();
      visible.clear();
      targets.forEach((target) => observer.observe(target));
      selectCurrent();
    };
    const observe = () => {
      observer?.takeRecords();
      observer?.disconnect();
      const headerHeight = Math.ceil(document.querySelector('header')?.getBoundingClientRect().height || 0);
      const bottomMargin = Math.floor(window.innerHeight * .55);
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        });
        selectCurrent();
      }, { rootMargin: `-${headerHeight + 1}px 0px -${bottomMargin}px 0px`, threshold: 0 });
      refresh();
    };
    const sync = () => {
      clearTimeout(settleTimer);
      settleTimer = 0;
      cancelAnimationFrame(refreshFrame);
      refreshFrame = requestAnimationFrame(() => { refreshFrame = 0; refresh(); });
    };
    observe();
    window.addEventListener('scroll', settleScroll, { passive: true });
    window.addEventListener('resize', observe);
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    window.addEventListener('locationchange', sync);
    return () => {
      clearTimeout(settleTimer);
      cancelAnimationFrame(refreshFrame);
      observer.disconnect();
      window.removeEventListener('scroll', settleScroll);
      window.removeEventListener('resize', observe);
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
      window.removeEventListener('locationchange', sync);
    };
  }, [isHome]);

  return <section ref={section} className={`platform-editorial platform-editorial--${variant}`} data-platform-motion={reduced ? 'reduced' : 'full'} data-platform-performance={performance} aria-labelledby={`${uid}-heading`}>
    <div className="platform-editorial__container">
      <header className="platform-editorial__heading"><div><p>TECHNOLOGY PLATFORMS</p><h2 id={`${uid}-heading`}>{isHome ? '让工具，跟上创作。' : '技术平台'}</h2></div><span>{isHome ? '用一张画布，衔接模型、素材与任务。' : '创作、发行与内容审核。'}</span></header>
      {isHome ? <HomePreview /> : <>
        <PageTabs className="platform-editorial__tabs" label="技术平台章节" activeKey={activeId}>{showcasePlatforms.map((platform) => <a href={`#${platform.id}`} className={activeId === platform.id ? 'is-active' : undefined} aria-current={activeId === platform.id ? 'location' : undefined} key={platform.id}>{chapterLabels[platform.id]}</a>)}</PageTabs>
        <div className="platform-editorial__platforms">
          {availablePlatforms.map((platform) => <section className="platform-editorial__platform" key={platform.id} id={platform.id} data-platform-section data-platform-available="true" aria-labelledby={`${uid}-${platform.id}-heading`}>
            {platform.id === production.id ? <ProductionProduct uid={uid} /> : <SupportingProduct platform={platform} uid={uid} />}
          </section>)}
          {upcomingPlatforms.length > 0 && <div className="platform-editorial__upcoming" aria-label="更多平台">
            <p className="platform-editorial__upcoming-label">更多平台</p>
            {upcomingPlatforms.map((platform) => <section className="platform-editorial__platform" key={platform.id} id={platform.id} data-platform-section data-platform-available="false" aria-labelledby={`${uid}-${platform.id}-heading`}><ComingSoonProduct platform={platform} uid={uid} /></section>)}
          </div>}
        </div>
      </>}
    </div>
  </section>;
}

export default PlatformShowcase;
