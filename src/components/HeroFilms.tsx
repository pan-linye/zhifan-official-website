import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { heroFilms } from '../data/media';
import { useSiteData } from '../data/SiteDataContext';
import { MediaImage } from './Media';
import { useBackgroundVideoBudget, useMotionPreference } from './MotionPreference';
import { useLanguage } from '../i18n/LanguageContext';
import { trText } from '../i18n/translations';
import { markMediaFailedAndGetFallback, resolveMediaUrl, useMediaCacheConfig } from '../utils/ossMedia';
import './hero-films.css';

type FilmState = 'loading' | 'playing' | 'paused' | 'blocked' | 'error';
const count = heroFilms.length;
const wrap = (index: number) => (index + count) % count;

export function HeroFilms({ hidden }: { hidden: boolean }) {
  const { isEn, pick } = useLanguage();
  const mediaCache = useMediaCacheConfig();
  const { site } = useSiteData();
  const { company, heroCopy } = site;
  const films = heroFilms.map((film, index) => {
    const rawTitle = heroCopy[index]?.filmTitle || film.title;
    const rawSrc = heroCopy[index]?.video || film.src;
    const rawPoster = heroCopy[index]?.poster || film.poster;
    return {
      rawSrc,
      src: resolveMediaUrl(rawSrc, { kind: 'video' }, mediaCache) || rawSrc,
      poster: rawPoster,
      resolvedPoster: resolveMediaUrl(rawPoster, { kind: 'image' }, mediaCache) || rawPoster,
      title: isEn ? trText(rawTitle) : rawTitle,
      english: heroCopy[index]?.filmEnglish || film.english,
    };
  });
  const filmsRef = useRef(films);
  filmsRef.current = films;
  const { reduced, performance: performanceTier, backgroundVideo, resumeBackgroundVideo } = useMotionPreference();
  const root = useRef<HTMLElement>(null);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const resumeTimes = useRef<number[]>([]);
  const releaseTimer = useRef(0);
  const [shown, setShown] = useState(0);
  const [framed, setFramed] = useState<number | null>(null);
  const [target, setTarget] = useState(0);
  const [state, setState] = useState<FilmState>('loading');
  const [inView, setInView] = useState(true);
  const [pageActive, setPageActive] = useState(() => !document.hidden);
  const runtime = useRef({ shown: 0, target: 0, framed: null as number | null, request: 0, alive: true, failed: false });
  const pending = useRef<(() => void) | null>(null);
  const automaticTarget = useRef<number | null>(null);
  const queuedAdvance = useRef<number | null>(null);
  const eligible = !reduced && !hidden && inView && pageActive;
  const canRun = eligible && backgroundVideo;
  const activeVideo = useRef<HTMLVideoElement | null>(null);
  activeVideo.current = videos.current[shown];
  useBackgroundVideoBudget(activeVideo, canRun && state === 'playing' && shown === target);
  const motionPaused = reduced || !backgroundVideo;
  const allowed = useRef(canRun);
  allowed.current = canRun;

  const releaseVideo = useCallback((index: number) => {
    const video = videos.current[index];
    if (!video) return;
    video.pause();
    video.preload = 'none';
    if (!video.hasAttribute('src')) return;
    resumeTimes.current[index] = video.ended ? 0 : video.currentTime;
    video.removeAttribute('src');
    // pause() keeps the decoder and download alive; load() with no source releases both.
    video.load();
  }, []);

  const releaseUnused = useCallback(() => {
    const current = runtime.current;
    videos.current.forEach((_, index) => {
      if (index !== current.target && index !== current.framed) releaseVideo(index);
    });
  }, [releaseVideo]);

  const cancelPending = useCallback(() => {
    clearTimeout(releaseTimer.current);
    runtime.current.request++;
    pending.current?.();
    pending.current = null;
  }, []);

  const hasFocus = useCallback(() => {
    const focused = document.activeElement;
    // Only defer when a slide change would hide the focused control. The stable
    // heading, carousel root and arrows also receive focus during navigation.
    return focused instanceof Element && Boolean(root.current?.contains(focused) && focused.closest('.home-film__copy, .home-film__recovery'));
  }, []);

  const deferAutomatic = useCallback((index: number) => {
    queuedAdvance.current = wrap(index);
    automaticTarget.current = null;
    cancelPending();
    videos.current.forEach((video) => video?.pause());
    runtime.current.target = runtime.current.shown;
    setTarget(runtime.current.shown);
    releaseUnused();
    setState('paused');
  }, [cancelPending, releaseUnused]);

  const start = useCallback((index: number, restart = true, automatic = false) => {
    const next = wrap(index);
    if (automatic && (hasFocus() || !allowed.current)) {
      deferAutomatic(next);
      return;
    }
    queuedAdvance.current = null;
    automaticTarget.current = automatic ? next : null;
    cancelPending();
    const current = runtime.current;
    current.target = next;
    current.failed = false;
    setTarget(next);
    const video = videos.current[next];
    if (!video) return;
    if (!allowed.current) {
      automaticTarget.current = null;
      videos.current.forEach((_, index) => releaseVideo(index));
      current.shown = next;
      current.framed = null;
      setShown(next);
      setFramed(null);
      setState('paused');
      return;
    }
    const token = current.request;
    let frameId: number | undefined;
    let rafId = 0;
    let finished = false;
    let playing = false;
    let hasFrame = false;
    const stillCurrent = () => current.alive && token === current.request && allowed.current;
    const clean = () => {
      clearTimeout(timeout);
      if (frameId !== undefined) video.cancelVideoFrameCallback(frameId);
      cancelAnimationFrame(rafId);
      video.removeEventListener('error', fail);
      video.removeEventListener('loadeddata', fallback);
    };
    const fail = (error?: unknown) => {
      if (finished || !stillCurrent()) return;
      const currentSrc = video.getAttribute('src') || undefined;
      const fb = !(error instanceof DOMException && error.name === 'NotAllowedError')
        ? markMediaFailedAndGetFallback(currentSrc, filmsRef.current[next]?.rawSrc)
        : null;
      if (fb && fb !== currentSrc) {
        finished = true;
        clean();
        pending.current = null;
        filmsRef.current[next].src = fb;
        start(next, restart, automatic);
        return;
      }
      finished = true;
      clean();
      pending.current = null;
      automaticTarget.current = null;
      video.pause();
      current.failed = true;
      setState(error instanceof DOMException && error.name === 'NotAllowedError' ? 'blocked' : 'error');
    };
    const commit = () => {
      if (finished || !playing || !hasFrame || !stillCurrent()) return;
      if (automatic && hasFocus()) {
        deferAutomatic(next);
        return;
      }
      finished = true;
      clean();
      pending.current = null;
      automaticTarget.current = null;
      const reveal = () => {
        current.shown = next;
        current.framed = next;
        setShown(next);
        setFramed(next);
        setState('playing');
      };
      // Do not leave a focusable old CTA between the guard and its DOM update.
      if (automatic) flushSync(reveal);
      else reveal();
      // Keep only the outgoing still frame for the crossfade, then release its decoder.
      videos.current.forEach((item, i) => { if (i !== next) item?.pause(); });
      const fade = root.current ? Number.parseFloat(getComputedStyle(root.current).getPropertyValue('--home-film-crossfade')) : 600;
      releaseTimer.current = window.setTimeout(releaseUnused, (Number.isFinite(fade) ? fade : 600) + 80);
    };
    const fallback = () => {
      if (typeof video.requestVideoFrameCallback === 'function') return;
      rafId = requestAnimationFrame(() => { hasFrame = video.readyState >= 2; commit(); });
    };
    const timeout = window.setTimeout(() => fail(), 15000);
    pending.current = () => { finished = true; clean(); };
    // The outgoing last frame can fade without a second video decoding in parallel.
    videos.current.forEach((item, i) => { if (i !== next) item?.pause(); });
    releaseUnused();
    video.muted = true;
    video.defaultMuted = true;
    video.loop = false;
    // The playback controller owns src so play() stays within the recovery gesture.
    // Inactive films have no source: preload="none" alone does not release a decoder.
    video.preload = 'auto';
    if (video.getAttribute('src') !== filmsRef.current[next].src) {
      const position = restart ? 0 : video.hasAttribute('src') ? video.currentTime : resumeTimes.current[next] || 0;
      if (current.framed === next) {
        current.framed = null;
        setFramed(null);
      }
      video.src = filmsRef.current[next].src;
      video.currentTime = position;
    } else if (video.error) video.load();
    if (restart || video.ended) video.currentTime = 0;
    setState('loading');
    video.addEventListener('error', fail, { once: true });
    video.addEventListener('loadeddata', fallback);
    if (typeof video.requestVideoFrameCallback === 'function') {
      frameId = video.requestVideoFrameCallback(() => { hasFrame = true; commit(); });
    }
    // Call play synchronously: a recovery button must retain its user gesture.
    void video.play().then(() => {
      if (!stillCurrent()) { if (runtime.current.target !== next) video.pause(); return; }
      playing = true;
      fallback();
      commit();
    }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError' && !stillCurrent()) return;
      fail(error);
    });
  }, [cancelPending, deferAutomatic, hasFocus, releaseUnused, releaseVideo]);

  useEffect(() => {
    runtime.current.alive = true;
    const header = document.querySelector('header.chrome-header');
    let observer: IntersectionObserver | undefined;
    let headerHeight = -1;
    const observeVisibleArea = () => {
      const height = Math.ceil(header?.getBoundingClientRect().height || 0);
      if (height === headerHeight) return;
      headerHeight = height;
      observer?.disconnect();
      observer = new IntersectionObserver(([entry]) => {
        // A strip behind the fixed header is not visible content. Ignore the
        // threshold's tiny boundary strip too, including edge-only intersections.
        const visible = entry.isIntersecting && entry.intersectionRatio >= 0.01;
        if (!visible) {
          allowed.current = false;
          videos.current.forEach((video) => video?.pause());
        }
        setInView(visible);
      }, { threshold: 0.01, rootMargin: `-${height}px 0px 0px 0px` });
      if (root.current) observer.observe(root.current);
    };
    const headerResize = new ResizeObserver(observeVisibleArea);
    if (header) headerResize.observe(header);
    window.addEventListener('resize', observeVisibleArea);
    observeVisibleArea();
    const leave = () => {
      allowed.current = false;
      cancelPending();
      videos.current.forEach((video) => video?.pause());
      setPageActive(false);
    };
    const enter = () => setPageActive(!document.hidden);
    const visibility = () => { if (document.hidden) leave(); else enter(); };
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', enter);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      runtime.current.alive = false;
      cancelPending();
      videos.current.forEach((_, index) => releaseVideo(index));
      observer?.disconnect();
      headerResize.disconnect();
      window.removeEventListener('resize', observeVisibleArea);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', enter);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [cancelPending, releaseVideo]);

  useEffect(() => {
    if (canRun) {
      if (!runtime.current.failed) {
        // A recovery click has already started this source within its user gesture.
        if (pending.current && videos.current[runtime.current.target]?.getAttribute('src') === filmsRef.current[runtime.current.target].src) return;
        const queued = queuedAdvance.current;
        if (queued !== null) {
          if (!hasFocus()) start(queued, true, true);
        } else {
          const current = videos.current[runtime.current.target];
          const ended = Boolean(current?.ended);
          const next = ended ? wrap(runtime.current.target + 1) : runtime.current.target;
          start(next, false, ended);
        }
      }
    } else {
      if (automaticTarget.current !== null) deferAutomatic(automaticTarget.current);
      else cancelPending();
      videos.current.forEach((_, index) => releaseVideo(index));
      runtime.current.framed = null;
      setFramed(null);
      setState((value) => value === 'loading' || value === 'playing' ? 'paused' : value);
    }
  }, [canRun, start, cancelPending, deferAutomatic, hasFocus, releaseVideo]);

  useEffect(() => {
    if (!canRun) return;
    let lastTime = videos.current[shown]?.currentTime ?? 0;
    let lastProgress = performance.now();
    const watch = window.setInterval(() => {
      const current = runtime.current;
      const video = videos.current[shown];
      if (!video || current.failed || shown !== current.target || current.framed !== shown || video.ended || video.paused) {
        lastProgress = performance.now();
        return;
      }
      if (Math.abs(video.currentTime - lastTime) > 0.02) {
        lastTime = video.currentTime;
        lastProgress = performance.now();
        setState((value) => value === 'loading' ? 'playing' : value);
      } else if (performance.now() - lastProgress > 12000) {
        current.failed = true;
        video.pause();
        setState('error');
      } else if (performance.now() - lastProgress > 1500) setState('loading');
    }, 750);
    return () => clearInterval(watch);
  }, [canRun, shown]);

  const move = (index: number, restart = true) => {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && root.current?.contains(focused) && focused.closest('.home-film__copy, .home-film__recovery')) {
      root.current.focus({ preventScroll: true });
    }
    if (eligible && !backgroundVideo) {
      resumeBackgroundVideo();
      allowed.current = true;
    }
    start(index, restart);
  };
  const onFocus = () => {
    if (automaticTarget.current !== null && hasFocus()) deferAutomatic(automaticTarget.current);
  };
  const onBlur = () => {
    queueMicrotask(() => {
      if (!runtime.current.alive || hasFocus() || !allowed.current) return;
      if (queuedAdvance.current !== null) start(queuedAdvance.current, true, true);
    });
  };
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    const index = runtime.current.target;
    if (event.key === 'ArrowLeft') { event.preventDefault(); move(index - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); move(index + 1); }
    if (event.key === 'Home') { event.preventDefault(); move(0); }
    if (event.key === 'End') { event.preventDefault(); move(count - 1); }
  };
  const recover = () => move(runtime.current.target, state === 'error');
  const needsRecovery = eligible && (!backgroundVideo || state === 'blocked' || state === 'error');
  const pauseReason = reduced ? 'reduced-motion' : hidden || !pageActive ? 'background' : !inView ? 'offscreen' : !backgroundVideo ? 'performance' : undefined;

  return <section ref={root} className="home-hero home-film-hero" data-home-running={canRun && state === 'playing'} data-film-state={state} data-film-active={shown} data-film-pause-reason={pauseReason} aria-label={pick('智帆电影影像', 'Zhifan Featured Films')} aria-roledescription={pick('轮播', 'carousel')} tabIndex={0} onKeyDown={onKey} onFocus={onFocus} onBlur={onBlur}>
    <h1 className="home-visually-hidden">{company.shortName} · {company.tagline}</h1>
    {films.map((film, index) => <MediaImage key={`${index}-${film.poster}`} className={`home-film__backdrop${shown === index ? ' is-visible' : ''}`} src={film.poster} alt="" loading="eager" loadWhen={index === shown || index === target || (canRun && performanceTier === 'balanced' && state === 'playing' && index === wrap(shown + 1))} fetchPriority={index === shown ? 'high' : 'low'} showRetry={false} />)}
    {films.map((film, index) => <video key={`${index}-${film.rawSrc}`} ref={(element) => { videos.current[index] = element; }} className={`home-film__video${framed === index && !motionPaused ? ' is-visible' : ''}`} poster={index === shown || index === target ? film.resolvedPoster : undefined} muted playsInline preload="none" loop={false} disablePictureInPicture aria-hidden="true" tabIndex={-1} data-film={film.title} onPlaying={() => {
      if (runtime.current.framed === index && runtime.current.target === index) setState('playing');
    }} onWaiting={() => {
      if (runtime.current.framed === index && runtime.current.target === index && allowed.current) setState('loading');
    }} onEnded={() => {
      const current = runtime.current;
      if (allowed.current && index === current.shown && index === current.target) start(index + 1, true, true);
    }} onError={(event) => {
      if (index !== runtime.current.target || !event.currentTarget.hasAttribute('src')) return;
      const currentSrc = event.currentTarget.getAttribute('src') || undefined;
      const fb = markMediaFailedAndGetFallback(currentSrc, filmsRef.current[index]?.rawSrc);
      if (fb && fb !== currentSrc) {
        filmsRef.current[index].src = fb;
        start(index, false);
        return;
      }
      runtime.current.failed = true;
      setState('error');
    }} />)}
    <div className="home-film__veil" aria-hidden="true" />
    <div aria-live="off">{heroCopy.map((copy, index) => <div key={`${index}-${copy.href}`} className={`home-film__copy${shown === index ? ' is-active' : ''}`} aria-hidden={shown !== index} inert={shown !== index}>
      <p className="home-film__eyebrow">{company.shortName}<span aria-hidden="true"> / </span>{copy.eyebrow}</p>
      <h2>{copy.title}</h2><p className="home-film__description">{copy.description}</p>
      <div className="home-film__action"><a className="home-hero__link" href={copy.href}>{copy.label}<span aria-hidden="true">→</span></a></div>
    </div>)}</div>
    {films.map((film, index) => <div key={`${index}-${film.english}`} className={`home-film__caption${shown === index ? ' is-active' : ''}`} aria-hidden={shown !== index}><span>FILM {String(index + 1).padStart(2, '0')} / 03</span><strong>{film.title}</strong>{film.title.trim().toUpperCase() !== film.english.trim().toUpperCase() && <span>{film.english}</span>}</div>)}
    <div className="home-hero__arrows"><button className="home-hero__arrow" aria-label={pick('上一部影片', 'Previous film')} onClick={() => move(runtime.current.target - 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg></button><button className="home-hero__arrow" aria-label={pick('下一部影片', 'Next film')} onClick={() => move(runtime.current.target + 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg></button></div>
    <div className="home-film__status" data-visible={state === 'loading'} role="status" aria-hidden={state !== 'loading'}><span className="home-film__spinner" aria-hidden="true" /><span>{pick('正在载入影片', 'Loading film')}</span></div>
    <div className="home-film__recovery" data-visible={needsRecovery} aria-hidden={!needsRecovery} inert={!needsRecovery} role="status"><p>{!backgroundVideo ? pick('影像已暂停', 'Playback paused') : state === 'blocked' ? pick('点击播放，开启影像', 'Click to play reel') : pick('影片暂时无法播放', 'Video temporarily unavailable')}</p><button onClick={recover}>{!backgroundVideo ? pick('继续影像', 'Resume') : state === 'blocked' ? pick('播放影片', 'Play') : pick('重新播放', 'Replay')}</button>{backgroundVideo && <button onClick={() => move(runtime.current.target + 1)}>{pick('下一部', 'Next')}</button>}</div>
    <a href="#home-business" className="home-hero__scroll" aria-label={pick('向下查看业务板块', 'Scroll down to business segments')}><span aria-hidden="true">SCROLL DOWN</span><i className="home-hero__mouse" aria-hidden="true" /></a>
  </section>;
}
