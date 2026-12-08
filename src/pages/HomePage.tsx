import { useEffect, useRef, useState } from 'react';
import { caseStudies, company, cooperationChannels, primaryPlatforms, primaryServices, serviceSectionHref } from '../data/site';
import { media, serviceArtwork } from '../data/media';
import { useMotionPreference } from '../components/MotionPreference';
import { MediaBackground, MediaImage, MediaVideo } from '../components/Media';
import { HeroFilms } from '../components/HeroFilms';
import './home.css';

function useScrollReveal(reduced: boolean) {
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const elements = pageRef.current?.querySelectorAll('[data-home-reveal]:not(.home-revealed)');
    if (reduced) {
      elements?.forEach((element) => element.classList.add('home-revealed'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('home-revealed');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });
    elements?.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [reduced]);
  return pageRef;
}

function HomeHeading({ title, english, pulse = false }: { title: string; english: string; pulse?: boolean }) {
  const headingRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const heading = headingRef.current;
    if (!pulse || !heading) return;
    const observer = new IntersectionObserver(([entry]) => {
      heading.dataset.homeRhythmVisible = String(entry.isIntersecting);
    }, { threshold: 0.1 });
    observer.observe(heading);
    return () => observer.disconnect();
  }, [pulse]);
  return <div ref={headingRef} className={`home-heading${pulse ? ' home-heading--rhythm' : ''}`} data-home-reveal>
    {pulse && <span className="home-heading__rhythm" aria-hidden="true">{Array.from({ length: 7 }, (_, index) => <span className="home-heading__rhythm-piece" key={index} />)}</span>}
    <h2>{title}</h2><p>{english}</p>
  </div>;
}

function useDocumentHidden() {
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return hidden;
}

function AboutVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);
  function retry() {
    const video = videoRef.current;
    if (!video) return;
    video.focus({ preventScroll: true });
    setError(false);
    video.load();
    void video.play().catch((error: DOMException) => { if (error.name !== 'AbortError') setError(true); });
  }
  return <div className="home-about__video" data-home-reveal="right">
    {media.companyVideo ? <MediaVideo ref={videoRef} src={media.companyVideo} poster={media.companyPoster} controls playsInline preload="none" tabIndex={0} aria-label={`${company.shortName}公司介绍视频`} showRetry={false} onPlaying={() => setError(false)} onError={() => setError(true)} /> : <MediaImage src={media.companyPoster} alt={media.companyPosterAlt} loading="lazy" />}
    {media.companyVideo && <div className="home-about__video-error" data-visible={error} role="status" aria-hidden={!error} inert={!error}><p>视频暂时无法播放</p><button onClick={retry}>重新播放</button></div>}
  </div>;
}

const statistics = [
  { value: primaryServices.length, unit: '大', label: '业务板块' },
  { value: primaryPlatforms.length, unit: '大', label: '技术平台' },
  { value: 3, unit: '个', label: '联盟方向' },
  { value: 4, unit: '类', label: '合作通道' },
];

const featuredCaseStudies = caseStudies.slice(0, 6);

function Partnerships() {
  return <section className="home-partnerships"><div className="home-container"><HomeHeading title="开放合作" english="OPEN PARTNERSHIPS" /><div className="home-partnership-grid">{cooperationChannels.map((channel, index) => <a className="home-partnership" data-home-reveal href={`/hzhb.html#${channel.id}`} key={channel.id}><span className="home-partnership__number" aria-hidden="true">0{index + 1}</span><h3>{channel.title}</h3><p>{channel.description}</p><span className="home-partnership__link">合作详情 <span aria-hidden="true">→</span></span></a>)}</div><div className="home-partnerships__footer" data-home-reveal><p>{company.vision}</p><a href="/message.html" className="home-more">合作咨询 <span aria-hidden="true">→</span></a></div></div></section>;
}

function Statistics({ hidden }: { hidden: boolean }) {
  const { reduced } = useMotionPreference();
  const section = useRef<HTMLElement>(null);
  const played = useRef(false);
  const animations = useRef<Animation[]>([]);
  useEffect(() => {
    const element = section.current;
    if (!element) return;
    if (reduced || played.current) {
      element.dataset.homeCounted = 'true';
      played.current = true;
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      played.current = true;
      element.dataset.homeCounted = 'true';
      animations.current = Array.from(element.querySelectorAll<HTMLElement>('.home-statistics__reel'), (reel) => {
        const animation = reel.animate([{ transform: 'translate3d(0,0,0)' }, { transform: reel.style.transform }], { duration: 850, easing: 'cubic-bezier(.22,.61,.36,1)' });
        if (document.hidden) animation.pause();
        return animation;
      });
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => { observer.disconnect(); animations.current.forEach((animation) => animation.cancel()); animations.current = []; };
  }, [reduced]);
  useEffect(() => {
    animations.current.forEach((animation) => {
      if (animation.playState === 'finished' || animation.playState === 'idle') return;
      if (hidden) animation.pause();
      else animation.play();
    });
  }, [hidden]);
  return <MediaBackground as="section" ref={section} className="home-statistics" aria-label="智帆业务与平台矩阵" image={serviceArtwork.statistics} overlay="linear-gradient(90deg,rgba(17,14,11,.32),rgba(17,14,11,.24) 50%,rgba(17,14,11,.32))"><div className="home-container home-statistics__grid">{statistics.map((item) => <div key={item.label}><strong aria-label={`${item.value}${item.unit}${item.label}`}><span className="home-statistics__number" style={{ minWidth: `${String(item.value).length}ch` }} aria-hidden="true"><span className="home-statistics__reel" style={{ transform: `translate3d(0,-${(item.value * 1.15).toFixed(2)}em,0)` }}>{Array.from({ length: item.value + 1 }, (_, digit) => <span key={digit}>{digit}</span>)}</span></span><sup aria-hidden="true">{item.unit}</sup></strong><p>{item.label}</p></div>)}</div></MediaBackground>;
}

export function HomePage() {
  const { reduced } = useMotionPreference();
  const hidden = useDocumentHidden();
  const pageRef = useScrollReveal(reduced);
  return <div ref={pageRef} className="home-page" data-home-hidden={hidden ? 'true' : undefined}>
    <HeroFilms hidden={hidden} />
    <section className="home-business" id="home-business">
      <div className="home-container"><div className="home-business__heading"><HomeHeading title="业务板块" english="BUSINESS SEGMENTS" pulse /><p className="home-business__intro" data-home-reveal>{company.vision}</p></div>
        <div className="home-services">{primaryServices.map((service) => <article className="home-service" data-service={service.id} data-home-reveal key={service.id}>
          <MediaImage className="home-service__image" src={media.homeServiceImages[service.id]} alt="" width="1600" height={service.id === 'film' ? '900' : '1000'} loading="lazy" showRetry={false} />
          <div className="home-service__content"><span className="home-service__index" aria-hidden="true">{String(primaryServices.indexOf(service) + 1).padStart(2, '0')}</span><a className="home-service__title" href={serviceSectionHref(service.id)}><div className="home-service__label"><h3>{service.shortTitle || service.title}</h3><p>{service.english}</p></div><span className="home-service__cue" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></span></a><div className="home-service__details"><p className="home-service__description">{service.description}</p><div className="home-service__types">{service.items.map((item) => <a href={item === '创客集市' ? '/services.html#marketplace' : serviceSectionHref(service.id)} key={item}>{item}</a>)}</div><a className="home-service__more" href={serviceSectionHref(service.id)}>了解更多 <span aria-hidden="true">→</span></a></div></div>
        </article>)}</div>
      </div>
    </section>
    <section className="home-cases home-cases--films" id="home-works"><div className="home-container"><HomeHeading title="代表作品" english="SELECTED WORKS" pulse /><div className="home-services home-works">{featuredCaseStudies.map((item, index) => <a className="home-service home-work" data-work={item.id} data-home-reveal href={item.href} key={item.id} aria-labelledby={`home-work-title-${item.id}`} aria-describedby={`home-work-description-${item.id}`}>
      <MediaImage className="home-service__image home-work__image" src={media.caseImages[item.id]} alt="" width="941" height="1672" loading="lazy" showRetry={false} />
      <div className="home-work__meta"><span className="home-work__index" aria-hidden="true">{String(index + 1).padStart(2, '0')} <span>/ {String(featuredCaseStudies.length).padStart(2, '0')}</span></span><span className="home-work__type">{item.type}</span></div>
      <div className="home-service__content"><p className="home-work__description" id={`home-work-description-${item.id}`}>{item.description}</p><div className="home-service__title"><div className="home-service__label"><h3 id={`home-work-title-${item.id}`}>{item.title}</h3></div><span className="home-service__cue" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></span></div></div>
    </a>)}</div><a href="/products_1/2.html" className="home-more">全部作品 <span aria-hidden="true">→</span></a></div></section>
    <section className="home-about"><div className="home-container home-about__layout"><div className="home-about__copy" data-home-reveal="left"><p className="home-about__english">ABOUT ZHIFAN</p><h2>公司简介</h2><span className="home-about__line" aria-hidden="true" /><h3>{company.tagline}</h3><p>{company.summary}</p><a href="/about.html" className="home-more">了解智帆 <span aria-hidden="true">→</span></a></div><AboutVideo /></div></section>
    <Statistics hidden={hidden} />
    <Partnerships />
  </div>;
}

export default HomePage;
