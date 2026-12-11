import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Service } from '../../data/site';
import { useSiteData } from '../../data/SiteDataContext';
import { aiStageVisuals, canvasShowcase, media, type ShowcaseVisual } from '../../data/media';
import { PageHero } from '../../components/PageHero';
import { PageTabs } from '../../components/PageTabs';
import { ShowcaseMedia } from '../../components/ShowcaseMedia';
import { useMotionPreference } from '../../components/MotionPreference';
import { getLockedAnchorId, isProgrammaticScrolling, smoothScrollToElement } from '../../components/anchorScroll';
import { useLanguage } from '../../i18n/LanguageContext';
import { serviceImageNotesEn } from '../../i18n/translations';
import './business.css';

const servicePlatforms: Record<string, string> = {
  training: 'teaching', ai: 'production', distribution: 'novadramas', youth: 'youth',
};

function serviceFromHash(list: Service[]) {
  const id = window.location.hash.slice(1);
  if (id === 'marketplace') return 'ai';
  return list.some((service) => service.id === id) ? id : list[0]?.id || '';
}

function visualFor(service: Service, isEn: boolean): ShowcaseVisual {
  const note = isEn ? serviceImageNotesEn[service.id] : media.serviceImageNotes[service.id];
  if (service.id === 'ai') {
    return isEn
      ? { ...canvasShowcase[0], alt: 'Xisheng live canvas featuring character, scene, and brand references with node connections', caption: note || '' }
      : canvasShowcase[0];
  }
  if (service.id === 'film') return {
    src: media.homeServiceImages.film,
    alt: note || (isEn ? 'Zhifan AI short-drama key art' : '智帆科技 AI 短剧代表作品视觉'),
    caption: note || (isEn ? 'AI Short Dramas · Selected Key Art' : 'AI 短剧 · 代表作品视觉'),
  };
  return {
    src: media.serviceImages[service.id],
    alt: note || (isEn ? `${service.title} showcase` : `${service.title}业务展示`),
    caption: note || '',
  };
}

function BusinessVisual({ service }: { service: Service }) {
  const { isEn } = useLanguage();
  const visual = visualFor(service, isEn);
  return <figure className={`work-business-visual work-business-visual--${service.id}`}>
    <ShowcaseMedia className="work-business-visual__media" src={visual.src} alt={visual.alt} video={visual.video} width={1600} height={service.id === 'film' ? 900 : 1000} />
  </figure>;
}

function BusinessCopy({ service, index }: { service: Service; index: string }) {
  const { pick } = useLanguage();
  const { site } = useSiteData();
  const platformId = servicePlatforms[service.id];
  const platform = site.platforms.find((item) => item.id === platformId);

  return <div className="work-business-copy">
    <p className="work-business-copy__eyebrow"><span aria-hidden="true">{index}</span>{service.english}</p>
    <h2 id={`business-${service.id}-heading`}>{service.id === 'distribution'
      ? service.title.split(' ').map((part, idx) => <Fragment key={`${part}-${idx}`}>{idx > 0 ? ' ' : null}<span className="work-business-title-part">{part}</span></Fragment>)
      : service.title}</h2>
    <p className="work-business-copy__summary">{service.description}</p>
    <ul className="work-business-copy__items" aria-label={pick(`${service.shortTitle}服务内容`, `${service.shortTitle} scope`)}>
      {service.items.map((item) => <li key={item} id={service.id === 'ai' && (item === '创客集市' || item === 'Creator Marketplace') ? 'marketplace' : undefined}>{item}</li>)}
    </ul>
    <div className="work-business-copy__links">
      <a href={`/message.html?cooperation=${encodeURIComponent(service.title)}`}>{pick('咨询合作', 'Inquire')}<span aria-hidden="true">↗</span></a>
      {service.id === 'film' ? <a href="/products_1/2.html">{pick('查看代表作品', 'Selected Works')}<span aria-hidden="true">→</span></a>
        : platform?.href ? <a href={platform.href} target="_blank" rel="noopener noreferrer">{platform.entryLabel || pick('进入平台', 'Open Platform')}<span aria-hidden="true">↗</span><span className="work-business-sr-only">{pick('（在新窗口打开）', ' (opens in a new tab)')}</span></a>
          : <a href={`/platforms.html#${platformId}`}>{pick('了解技术平台', 'Explore Platform')}<span aria-hidden="true">→</span></a>}
    </div>
  </div>;
}

export function BusinessOverview() {
  const root = useRef<HTMLDivElement>(null);
  const { reduced, performance } = useMotionPreference();
  const { isEn, pick } = useLanguage();
  const { site, primaryServices } = useSiteData();
  const [activeId, setActiveId] = useState(() => serviceFromHash(primaryServices));

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const targets = Array.from(element.querySelectorAll<HTMLElement>('[data-business-reveal]'));
    if (reduced) {
      targets.forEach((target) => { target.dataset.businessReveal = 'done'; });
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const target = entry.target as HTMLElement;
        target.dataset.businessVisible = String(entry.isIntersecting);
        if (entry.isIntersecting && target.dataset.businessReveal === 'pending') target.dataset.businessReveal = 'playing';
      });
    }, { threshold: .08, rootMargin: '0px 0px -24px 0px' });
    const finish = (event: AnimationEvent) => {
      if (event.animationName !== 'work-business-enter' || !(event.target instanceof HTMLElement)) return;
      event.target.dataset.businessReveal = 'done';
      observer.unobserve(event.target);
    };
    const focus = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement)) return;
      const target = event.target.closest<HTMLElement>('[data-business-reveal]');
      if (!target) return;
      target.dataset.businessReveal = 'done';
      observer.unobserve(target);
    };
    const visibility = () => { element.dataset.businessHidden = String(document.hidden); };
    targets.filter((target) => target.dataset.businessReveal !== 'done').forEach((target) => observer.observe(target));
    visibility();
    element.addEventListener('animationend', finish);
    element.addEventListener('focusin', focus);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer.disconnect();
      element.removeEventListener('animationend', finish);
      element.removeEventListener('focusin', focus);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [reduced]);

  function selectService(serviceId: string) {
    setActiveId(serviceId);
    const nextHash = `#${serviceId}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
    const target = document.getElementById(serviceId);
    if (target) {
      smoothScrollToElement(target, { immediate: reduced, lockId: serviceId });
    }
  }

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const sections = Array.from(element.querySelectorAll<HTMLElement>('[data-business-section]'));
    if (!sections.length) return;
    const validIds = new Set(sections.map((item) => item.id));
    let settleTimer = 0;
    const sync = () => {
      const locked = getLockedAnchorId();
      if (locked) {
        const mapped = locked === 'marketplace' ? 'ai' : locked;
        if (validIds.has(mapped)) {
          setActiveId(mapped);
          return;
        }
      }
      if (isProgrammaticScrolling()) return;

      const headerHeight = document.querySelector('header.chrome-header')?.getBoundingClientRect().height || 0;
      const tabsHeight = element.querySelector('.work-business-tabs')?.getBoundingClientRect().height || 0;
      const readingLine = headerHeight + tabsHeight + Math.min(window.innerHeight * .22, 150);

      const scroller = document.scrollingElement || document.documentElement;
      if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 3) {
        const last = sections[sections.length - 1];
        if (last) setActiveId(last.id);
        return;
      }

      let chosen = sections[0]?.id;
      for (const sectionEl of sections) {
        const bounds = sectionEl.getBoundingClientRect();
        if (bounds.top <= readingLine) {
          chosen = sectionEl.id;
        } else {
          break;
        }
      }
      if (chosen) setActiveId(chosen);
    };
    const onScroll = () => {
      if (!isProgrammaticScrolling()) sync();
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(sync, 120);
    };
    const syncFromUrl = () => {
      const hashId = window.location.hash.slice(1);
      const mapped = hashId === 'marketplace' ? 'ai' : hashId;
      if (mapped && validIds.has(mapped)) {
        setActiveId(mapped);
        return;
      }
      sync();
    };
    syncFromUrl();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', sync);
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('locationchange', syncFromUrl);
    window.addEventListener('zhifan:scrollend', sync);
    return () => {
      clearTimeout(settleTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', sync);
      window.removeEventListener('hashchange', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('locationchange', syncFromUrl);
      window.removeEventListener('zhifan:scrollend', sync);
    };
  }, [primaryServices.length]);

  return <div className="work-business-page" ref={root} data-business-motion={reduced ? 'reduced' : 'full'} data-business-performance={performance}>
    <PageHero title={pick('业务板块', 'Business Segments')} english="BUSINESS SEGMENTS" image={media.innerBanner} />
    <div className="work-business-content">
      <div className="work-business-heading"><div><p>AI AUDIOVISUAL SERVICES</p><h2>{pick('从学习，到创作与发行。', 'From Training to Creation & Global Release.')}</h2></div></div>
      <PageTabs sticky className="work-business-tabs" label={pick('业务章节', 'Business sections')} activeKey={activeId}>
        {primaryServices.map((service) => <a
          key={service.id}
          href={`#${service.id}`}
          className={activeId === service.id ? 'is-active' : undefined}
          aria-current={activeId === service.id ? 'location' : undefined}
          onClick={(event) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            selectService(service.id);
          }}
        >{service.shortTitle}</a>)}
      </PageTabs>
      <div className="work-business-sections">
        {primaryServices.map((service, index) => <section className="work-business-section" id={service.id} key={service.id} data-business-section aria-labelledby={`business-${service.id}-heading`}>
          <div className="work-business-row" data-business-reveal="pending">
            <BusinessCopy service={service} index={String(index + 1).padStart(2, '0')} /><BusinessVisual service={service} />
          </div>
        </section>)}
      </div>
      <aside className="work-business-cooperation"><div><p>WORK WITH {site.company.english}</p><h2>{isEn ? <>Give Every Creative Idea <strong>Its Next Step.</strong></> : <>让每一份创意，<strong>都有下一步。</strong></>}</h2></div><a href="/message.html">{pick('合作咨询', 'Start a Conversation')}<span aria-hidden="true">↗</span></a></aside>
    </div>
  </div>;
}

export default BusinessOverview;
