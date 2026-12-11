import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { company, platforms, primaryServices, services, type Service } from '../../data/site';
import { aiStageVisuals, canvasShowcase, media, type ShowcaseVisual } from '../../data/media';
import { PageHero } from '../../components/PageHero';
import { PageTabs } from '../../components/PageTabs';
import { ShowcaseMedia } from '../../components/ShowcaseMedia';
import { useMotionPreference } from '../../components/MotionPreference';
import './business.css';

const marketplace = services.find((service) => service.id === 'marketplace');
const servicePlatforms: Record<string, string> = {
  training: 'teaching', ai: 'production', distribution: 'novadramas', youth: 'youth',
};

function serviceFromHash() {
  const id = window.location.hash.slice(1);
  if (id === 'marketplace') return 'ai';
  return primaryServices.some((service) => service.id === id) ? id : primaryServices[0]?.id || '';
}

function visualFor(service: Service): ShowcaseVisual {
  if (service.id === 'ai') return canvasShowcase[0];
  if (service.id === 'film') return {
    src: media.homeServiceImages.film,
    alt: media.serviceImageNotes.film || '智帆科技 AI 短剧代表作品视觉',
    caption: media.serviceImageNotes.film || 'AI 短剧 · 代表作品视觉',
  };
  return {
    src: media.serviceImages[service.id],
    alt: media.serviceImageNotes[service.id] || `${service.title}业务展示`,
    caption: media.serviceImageNotes[service.id] || '',
  };
}

function BusinessVisual({ service, internal = false }: { service: Service; internal?: boolean }) {
  const visual = internal ? aiStageVisuals['创客集市'] : visualFor(service);
  return <figure className={`work-business-visual work-business-visual--${service.id}`}>
    <ShowcaseMedia className="work-business-visual__media" src={visual.src} alt={visual.alt} video={visual.video} width={1600} height={service.id === 'film' ? 900 : 1000} />
    <figcaption>{visual.caption}</figcaption>
  </figure>;
}

function BusinessCopy({ service, index, internal = false }: { service: Service; index: string; internal?: boolean }) {
  const Heading = internal ? 'h3' : 'h2';
  const platformId = servicePlatforms[service.id];
  const platform = platforms.find((item) => item.id === platformId);
  // Marketplace is explained within production; its third detail repeats the
  // supporting workflow, so two short highlights keep the overview readable.
  const highlights = service.details.slice(0, internal || service.id === 'ai' ? 2 : 3);

  return <div className="work-business-copy">
    <p className="work-business-copy__eyebrow"><span aria-hidden="true">{index}</span>{internal ? '戏笙 AI 聚合平台内' : service.english}</p>
    <Heading id={`business-${service.id}-heading`}>{service.id === 'distribution'
      ? service.title.split(' ').map((part, index) => <Fragment key={part}>{index > 0 ? ' ' : null}<span className="work-business-title-part">{part}</span></Fragment>)
      : service.title}</Heading>
    <p className="work-business-copy__summary">{service.description}</p>
    <ul className="work-business-copy__items" aria-label={`${service.shortTitle}服务内容`}>
      {service.items.map((item) => <li key={item}>{item}</li>)}
    </ul>
    <ul className="work-business-copy__highlights" aria-label={`${service.shortTitle}业务亮点`}>
      {highlights.map((detail) => <li key={detail}>{detail}</li>)}
    </ul>
    <div className="work-business-copy__links">
      <a href="/message.html">咨询合作<span aria-hidden="true">↗</span></a>
      {internal ? <a href="/platforms.html#marketplace">了解平台服务<span aria-hidden="true">→</span></a>
        : service.id === 'film' ? <a href="/products_1/2.html">查看代表作品<span aria-hidden="true">→</span></a>
          : platform?.href ? <a href={platform.href} target="_blank" rel="noopener noreferrer">{platform.entryLabel || '进入平台'}<span aria-hidden="true">↗</span><span className="work-business-sr-only">（在新窗口打开）</span></a>
            : <a href={`/platforms.html#${platformId}`}>了解技术平台<span aria-hidden="true">→</span></a>}
    </div>
  </div>;
}

export function BusinessOverview() {
  const root = useRef<HTMLDivElement>(null);
  const { reduced, performance } = useMotionPreference();
  const [activeId, setActiveId] = useState(serviceFromHash);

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

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const sections = Array.from(element.querySelectorAll<HTMLElement>('[data-business-section]'));
    if (!sections.length) return;
    let observer: IntersectionObserver;
    let settleTimer = 0;
    const sync = () => {
      const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
      const readingLine = headerHeight + Math.min(window.innerHeight * .22, 160);
      const current = sections.find((section) => {
        const bounds = section.getBoundingClientRect();
        return bounds.top <= readingLine && bounds.bottom > readingLine;
      });
      if (current) setActiveId(current.id);
      else if (sections[0]?.getBoundingClientRect().top > readingLine) setActiveId(sections[0].id);
      else if (sections[sections.length - 1].getBoundingClientRect().bottom <= readingLine) setActiveId(sections[sections.length - 1].id);
    };
    const settle = () => {
      clearTimeout(settleTimer);
      // One read after scrolling rests also handles interrupted anchor scrolls
      // and history restoration without measuring on every animation frame.
      settleTimer = window.setTimeout(sync, 120);
    };
    const observe = () => {
      observer?.disconnect();
      const headerHeight = Math.ceil(document.querySelector('header')?.getBoundingClientRect().height || 0);
      observer = new IntersectionObserver(sync, {
        rootMargin: `-${headerHeight}px 0px -${Math.floor(window.innerHeight * .55)}px 0px`, threshold: 0,
      });
      sections.forEach((section) => observer.observe(section));
      sync();
    };
    observe();
    window.addEventListener('scroll', settle, { passive: true });
    window.addEventListener('resize', observe);
    window.addEventListener('hashchange', settle);
    window.addEventListener('popstate', settle);
    window.addEventListener('locationchange', settle);
    return () => {
      clearTimeout(settleTimer);
      observer.disconnect();
      window.removeEventListener('scroll', settle);
      window.removeEventListener('resize', observe);
      window.removeEventListener('hashchange', settle);
      window.removeEventListener('popstate', settle);
      window.removeEventListener('locationchange', settle);
    };
  }, []);

  return <div className="work-business-page" ref={root} data-business-motion={reduced ? 'reduced' : 'full'} data-business-performance={performance}>
    <PageHero title="业务板块" english="BUSINESS SEGMENTS" image={media.innerBanner} />
    <PageTabs className="work-business-tabs" label="业务章节" activeKey={activeId}>
      {primaryServices.map((service) => <a key={service.id} href={`#${service.id}`} className={activeId === service.id ? 'is-active' : undefined} aria-current={activeId === service.id ? 'location' : undefined}>{service.shortTitle}</a>)}
    </PageTabs>
    <div className="work-business-content">
      <div className="work-business-heading"><div><p>AI AUDIOVISUAL SERVICES</p><h2>从学习，到创作与发行。</h2></div><p>围绕人才、工具与内容，连接每一个创作环节。</p></div>
      <div className="work-business-sections">
        {primaryServices.map((service, index) => {
          // Marketplace adds an inner row to AI; keep the following image/copy
          // sequence alternating while the five anchors stay on stable boxes.
          const reverse = index === 1 || (index > 1 && index % 2 === 0);
          return <section className="work-business-section" id={service.id} key={service.id} data-business-section aria-labelledby={`business-${service.id}-heading`}>
            <div className={`work-business-row${reverse ? ' work-business-row--reverse' : ''}`} data-business-reveal="pending">
              <BusinessVisual service={service} /><BusinessCopy service={service} index={String(index + 1).padStart(2, '0')} />
            </div>
            {service.id === 'ai' && marketplace && <section className="work-business-marketplace" id="marketplace" aria-labelledby="business-marketplace-heading">
              <div className="work-business-row" data-business-reveal="pending"><BusinessVisual service={marketplace} internal /><BusinessCopy service={marketplace} index="02.1" internal /></div>
            </section>}
          </section>;
        })}
      </div>
      <aside className="work-business-cooperation"><div><p>WORK WITH {company.english}</p><h2>让每一份创意，都有下一步。</h2></div><a href="/message.html">合作咨询<span aria-hidden="true">↗</span></a></aside>
    </div>
  </div>;
}

export default BusinessOverview;
