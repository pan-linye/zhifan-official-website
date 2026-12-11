import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Platform } from '../../data/site';
import { useSiteData, type SitePlatformConfig } from '../../data/SiteDataContext';
import { canvasShowcase, media, platformFeatureVisuals, type ShowcaseVisual } from '../../data/media';
import { ShowcaseMedia } from '../../components/ShowcaseMedia';
import { PageTabs } from '../../components/PageTabs';
import { useMotionPreference } from '../../components/MotionPreference';
import { getLockedAnchorId, isProgrammaticScrolling, smoothScrollToElement } from '../../components/anchorScroll';
import { creationFeatures, marketplaceEntries, type CreationFeatureKey } from './platform-content';
import { ProductDiagram } from './ProductDiagram';
import { ReviewAnimation } from './ReviewAnimation';
import { useLanguage } from '../../i18n/LanguageContext';
import './platforms.css';

type PlatformShowcaseProps = { variant?: 'page' | 'home' };

function resolveShowcaseTabId(
  rawId: string,
  allPlatforms: SitePlatformConfig[],
  showcaseList: SitePlatformConfig[],
  fallbackId: string,
) {
  if (!rawId) return fallbackId;
  if (showcaseList.some((platform) => platform.id === rawId)) return rawId;
  const matched = allPlatforms.find((platform) => platform.id === rawId);
  if (matched?.parentId && showcaseList.some((platform) => platform.id === matched.parentId)) {
    return matched.parentId;
  }
  return fallbackId;
}

const creationFeatureLabelsEn: Record<CreationFeatureKey, string> = {
  nodes: 'Node Canvas',
  models: 'Models & Specs',
  references: 'Reference Control',
  tasks: 'Task Queue',
};

const featureVisualAltEn: Record<CreationFeatureKey, string> = {
  nodes: 'Image nodes and asset links on the live Xisheng creation canvas',
  models: 'Xisheng canvas screenshot showing video creation panel, native model menu, and references',
  references: 'Three reference groups and matching shot assets on the Xisheng demo canvas',
  tasks: 'Completed generation task records alongside fragrance and coastal output shots on Xisheng',
};

const marketplaceTitlesEn: Record<string, string> = {
  '/market/explore?asset=script': 'Script Assets',
  '/market/creators': 'Creators',
  '/market/requests': 'Custom Briefs',
};

function PlatformEntry({ platform }: { platform: Platform }) {
  const { pick } = useLanguage();
  if (!platform.href) return null;
  return <a className="platform-editorial__entry" href={platform.href} target="_blank" rel="noopener noreferrer">
    {platform.entryLabel || pick('进入平台', 'Open Platform')}<span aria-hidden="true">↗</span><span className="platform-editorial__sr-only">{pick('（在新窗口打开）', ' (opens in a new tab)')}</span>
  </a>;
}

function ProductIntro({ platform, uid }: { platform: Platform; uid: string }) {
  return <header className="platform-editorial__product-name">
    <p className="platform-editorial__product-english">{platform.english}</p>
    <h3 id={`${uid}-${platform.id}-heading`}>{platform.title}</h3>
    <p className="platform-editorial__summary">{platform.description}</p>
    <PlatformEntry platform={platform} />
  </header>;
}

function ProductVisual({ visual, active = true, result = false }: { visual: ShowcaseVisual; active?: boolean; result?: boolean; captioned?: boolean }) {
  return <figure className={`platform-editorial__visual${result ? ' platform-editorial__visual--result' : ''}`}>
    <ShowcaseMedia className="platform-editorial__image" src={visual.src} alt={visual.alt} video={visual.video} active={active} width={1600} height={result ? 900 : 1000} />
  </figure>;
}

function CreationFeatures({ uid }: { uid: string }) {
  const { isEn, pick } = useLanguage();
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
    <div ref={tabs} className="platform-editorial__feature-tabs" role="tablist" aria-label={pick('聚合平台功能', 'Creation platform features')}>
      {creationFeatures.map((feature, index) => <button key={feature.id} type="button" role="tab" id={`${uid}-feature-${feature.id}`} aria-controls={`${uid}-panel-${feature.id}`} aria-selected={activeFeature === feature.id} tabIndex={activeFeature === feature.id ? 0 : -1} onClick={() => setActiveFeature(feature.id)} onKeyDown={(event) => moveTab(event, index)}>
        {isEn ? creationFeatureLabelsEn[feature.id] : feature.label}
      </button>)}
    </div>
    <div className="platform-editorial__feature-panels">
      {creationFeatures.map((feature) => {
        const active = activeFeature === feature.id;
        const baseVisual = platformFeatureVisuals[feature.id];
        const visual = isEn ? { ...baseVisual, alt: featureVisualAltEn[feature.id] } : baseVisual;
        return <div key={feature.id} className="platform-editorial__feature-panel" role="tabpanel" id={`${uid}-panel-${feature.id}`} aria-labelledby={`${uid}-feature-${feature.id}`} aria-hidden={!active} inert={!active} tabIndex={active ? 0 : -1} data-active={active}>
          <ProductVisual visual={visual} active={active} captioned={false} />
        </div>;
      })}
    </div>
  </div>;
}

function ProductionProduct({ uid, production, marketplace }: { uid: string; production: Platform; marketplace?: Platform }) {
  const { isEn, pick } = useLanguage();
  return <div className="platform-editorial__product" data-platform-reveal="pending">
    <ProductIntro platform={production} uid={uid} />
    <div className="platform-editorial__product-detail">
      <CreationFeatures uid={uid} />
      {marketplace && <section id="marketplace" className="platform-editorial__marketplace" aria-labelledby={`${uid}-marketplace-heading`}>
        <h4 className="platform-editorial__detail-label" id={`${uid}-marketplace-heading`}>{marketplace.title}<span>{pick('聚合平台内', 'Built into Xisheng AI')}</span></h4>
        <ul className="platform-editorial__market-links">{marketplaceEntries.map((entry) => <li key={entry.path}>
          <a href={production.href ? new URL(entry.path, production.href).href : '#marketplace'} target={production.href ? '_blank' : undefined} rel={production.href ? 'noopener noreferrer' : undefined}><span className="platform-editorial__market-title">{isEn ? (marketplaceTitlesEn[entry.path] || entry.title) : entry.title}<span aria-hidden="true">↗</span></span><span className="platform-editorial__sr-only">{pick('（在新窗口打开）', ' (opens in a new tab)')}</span></a>
        </li>)}</ul>
      </section>}
    </div>
  </div>;
}

function SupportingProduct({ platform, subPlatforms, uid }: { platform: SitePlatformConfig; subPlatforms: SitePlatformConfig[]; uid: string }) {
  const { isEn, pick } = useLanguage();
  const visual = platform.id === 'novadramas'
    ? { src: media.serviceImages.distribution, alt: pick('NOVADRAMAS 精选片库的真实页面', 'NOVADRAMAS live curated drama catalog'), caption: pick('NOVADRAMAS · 真实片库', 'NOVADRAMAS · Live Catalog') }
    : canvasShowcase[0] && undefined;
  const parentShortLabel = isEn
    ? `Built into ${platform.title.replace(/^Xisheng\s+/i, '')}`
    : `${platform.title.replace(/^戏笙\s*/, '')}内`;
  return <div className="platform-editorial__product" data-platform-reveal="pending">
    <ProductIntro platform={platform} uid={uid} />
    <div className="platform-editorial__product-detail">
      {platform.id === 'review' ? <ReviewAnimation /> : visual ? <ProductVisual visual={visual} /> : <ProductDiagram product={platform.id} />}
      {subPlatforms.length > 0 && <div className="platform-editorial__submodules" aria-label={pick(`${platform.title}内置模块`, `${platform.title} built-in modules`)}>
        <div className="platform-editorial__submodule-grid" data-count={subPlatforms.length}>
          {subPlatforms.map((sub) => <section key={sub.id} id={sub.id} className="platform-editorial__submodule" aria-labelledby={`${uid}-sub-${sub.id}`}>
            <div className="platform-editorial__submodule-head">
              <h4 id={`${uid}-sub-${sub.id}`}>{sub.title}</h4>
              <span>{parentShortLabel}</span>
            </div>
            {sub.features.length > 0 && <ul className="platform-editorial__submodule-features" aria-label={pick(`${sub.title}功能`, `${sub.title} features`)}>
              {sub.features.map((feat) => <li key={feat}>{feat}</li>)}
            </ul>}
            {sub.href && <a className="platform-editorial__submodule-link" href={sub.href} target="_blank" rel="noopener noreferrer">
              {sub.entryLabel || pick(`进入${sub.title}`, `Open ${sub.title}`)}<span aria-hidden="true">↗</span><span className="platform-editorial__sr-only">{pick('（在新窗口打开）', ' (opens in a new tab)')}</span>
            </a>}
          </section>)}
        </div>
      </div>}
    </div>
  </div>;
}

function ComingSoonProduct({ platform, uid }: { platform: Platform; uid: string }) {
  const { pick } = useLanguage();
  return <div className="platform-editorial__product platform-editorial__product--coming-soon" data-platform-reveal="pending">
    <div className="platform-editorial__product-name"><h3 id={`${uid}-${platform.id}-heading`}>{platform.title}</h3><p className="platform-editorial__product-english">{platform.english}</p></div>
    <p className="platform-editorial__coming-soon">{pick('敬请期待', 'Coming Soon')}</p>
  </div>;
}

function HomePreview({ production }: { production: Platform }) {
  const { isEn, pick } = useLanguage();
  const baseVisual = platformFeatureVisuals.nodes;
  const visual = isEn ? { ...baseVisual, alt: featureVisualAltEn.nodes } : baseVisual;
  return <div className="platform-editorial__home-preview" data-has-visual={Boolean(visual)} data-platform-reveal="pending">
    {visual && <ProductVisual visual={visual} />}
    <div className="platform-editorial__home-copy"><p className="platform-editorial__eyebrow">{production.title}</p><h3>{isEn ? <>Connect Ideas &amp; Assets<br />into Creation.</> : <>把想法与素材，<br />连成创作。</>}</h3><p className="platform-editorial__summary">{pick('从镜头说明到参考控制，在画布中组织图像与视频创作。', 'From shot notes to reference control, organize image and video creation on one canvas.')}</p><ul className="platform-editorial__home-features"><li>{pick('节点创作', 'Node Canvas')}</li><li>{pick('模型与参考', 'Models & References')}</li><li>{pick('任务管理', 'Task Queue')}</li></ul><a className="platform-editorial__entry" href="/platforms.html#production">{pick('探索技术平台', 'Explore Platforms')}<span aria-hidden="true">→</span></a></div>
  </div>;
}

export function PlatformShowcase({ variant = 'page' }: PlatformShowcaseProps) {
  const { reduced, performance } = useMotionPreference();
  const { pick } = useLanguage();
  const { site, primaryPlatforms } = useSiteData();
  const uid = useId().replace(/:/g, '');
  const { availablePlatforms, upcomingPlatforms, showcasePlatforms, production, marketplace, childrenByParent } = useMemo(() => {
    const productionFirst = [
      ...primaryPlatforms.filter((platform) => platform.id === 'production'),
      ...primaryPlatforms.filter((platform) => platform.id !== 'production'),
    ];
    const available = productionFirst.filter((platform) => Boolean(platform.href));
    const upcoming = productionFirst.filter((platform) => !platform.href);
    const showcase = [...available, ...upcoming];
    const prod = showcase.find((platform) => platform.id === 'production') || showcase[0];
    const market = site.platforms.find((platform) => platform.id === 'marketplace');
    const grouped = new Map<string, SitePlatformConfig[]>();
    for (const item of site.platforms) {
      if (!item.parentId || item.id === 'marketplace') continue;
      const list = grouped.get(item.parentId) || [];
      list.push(item);
      grouped.set(item.parentId, list);
    }
    return { availablePlatforms: available, upcomingPlatforms: upcoming, showcasePlatforms: showcase, production: prod, marketplace: market, childrenByParent: grouped };
  }, [primaryPlatforms, site.platforms]);
  const [activeId, setActiveId] = useState(() => resolveShowcaseTabId(window.location.hash.slice(1), site.platforms, showcasePlatforms, production?.id || 'production'));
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

  function selectPlatform(platformId: string) {
    setActiveId(platformId);
    const nextHash = `#${platformId}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
    const target = document.getElementById(platformId);
    if (target) {
      smoothScrollToElement(target, { immediate: reduced, lockId: platformId });
    }
  }

  useEffect(() => {
    if (isHome) return;
    const element = section.current;
    if (!element) return;
    const targets = Array.from(element.querySelectorAll<HTMLElement>('[data-platform-section]'));
    if (!targets.length) return;
    const validIds = new Set(targets.map((item) => item.id));
    let settleTimer = 0;

    const selectCurrent = () => {
      const locked = getLockedAnchorId();
      if (locked) {
        const mapped = resolveShowcaseTabId(locked, site.platforms, showcasePlatforms, '');
        if (mapped && validIds.has(mapped)) {
          setActiveId(mapped);
          return;
        }
      }
      if (isProgrammaticScrolling()) return;

      const headerHeight = document.querySelector('header.chrome-header')?.getBoundingClientRect().height || 0;
      const tabsHeight = element.querySelector('.platform-editorial__tabs')?.getBoundingClientRect().height || 0;
      const readingLine = headerHeight + tabsHeight + Math.min(window.innerHeight * 0.22, 140);

      const root = document.scrollingElement || document.documentElement;
      if (root.scrollHeight - root.clientHeight - root.scrollTop <= 3) {
        const last = targets[targets.length - 1];
        if (last) setActiveId(last.id);
        return;
      }

      let chosen = targets[0]?.id;
      for (const item of targets) {
        const bounds = item.getBoundingClientRect();
        if (bounds.top <= readingLine) {
          chosen = item.id;
        } else {
          break;
        }
      }
      if (chosen) setActiveId(chosen);
    };

    const onScroll = () => {
      if (!isProgrammaticScrolling()) selectCurrent();
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(selectCurrent, 120);
    };

    const syncFromUrl = () => {
      const hashId = window.location.hash.slice(1);
      const mapped = resolveShowcaseTabId(hashId, site.platforms, showcasePlatforms, '');
      if (mapped && validIds.has(mapped)) {
        setActiveId(mapped);
        return;
      }
      selectCurrent();
    };

    syncFromUrl();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', selectCurrent);
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('locationchange', syncFromUrl);
    window.addEventListener('zhifan:scrollend', selectCurrent);
    return () => {
      clearTimeout(settleTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', selectCurrent);
      window.removeEventListener('hashchange', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('locationchange', syncFromUrl);
      window.removeEventListener('zhifan:scrollend', selectCurrent);
    };
  }, [isHome, showcasePlatforms, site.platforms]);

  return <section ref={section} className={`platform-editorial platform-editorial--${variant}`} data-platform-motion={reduced ? 'reduced' : 'full'} data-platform-performance={performance} aria-labelledby={`${uid}-heading`}>
    <div className="platform-editorial__container">
      <header className="platform-editorial__heading"><div><p>TECHNOLOGY PLATFORMS</p><h2 id={`${uid}-heading`}>{isHome ? pick('让工具，跟上创作。', 'Tools That Keep Pace with Creation.') : pick('技术平台', 'Technology Platforms')}</h2></div></header>
      {isHome ? (production ? <HomePreview production={production} /> : null) : <>
        <PageTabs sticky className="platform-editorial__tabs" label={pick('技术平台章节', 'Platform sections')} activeKey={activeId}>{showcasePlatforms.map((platform) => <a
          href={`#${platform.id}`}
          className={activeId === platform.id ? 'is-active' : undefined}
          aria-current={activeId === platform.id ? 'location' : undefined}
          key={platform.id}
          onClick={(event) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            selectPlatform(platform.id);
          }}
        >{platform.chapterLabel || platform.title}</a>)}</PageTabs>
        <div className="platform-editorial__platforms">
          {availablePlatforms.map((platform) => <section className="platform-editorial__platform" key={platform.id} id={platform.id} data-platform-section data-platform-available="true" aria-labelledby={`${uid}-${platform.id}-heading`}>
            {production && platform.id === production.id ? <ProductionProduct uid={uid} production={production} marketplace={marketplace} /> : <SupportingProduct platform={platform} subPlatforms={childrenByParent.get(platform.id) || []} uid={uid} />}
          </section>)}
          {upcomingPlatforms.length > 0 && <div className="platform-editorial__upcoming" aria-label={pick('更多平台', 'More Platforms')}>
            <p className="platform-editorial__upcoming-label">{pick('更多平台', 'More Platforms')}</p>
            {upcomingPlatforms.map((platform) => <section className="platform-editorial__platform" key={platform.id} id={platform.id} data-platform-section data-platform-available="false" aria-labelledby={`${uid}-${platform.id}-heading`}><ComingSoonProduct platform={platform} uid={uid} /></section>)}
          </div>}
        </div>
      </>}
    </div>
  </section>;
}

export default PlatformShowcase;
