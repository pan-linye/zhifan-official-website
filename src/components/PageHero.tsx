import { useCallback, useEffect, useRef, useState } from 'react';
import { getPageFilm } from '../data/pageFilms';
import { MediaBackground } from './Media';
import { useBackgroundVideoBudget, useMotionPreference } from './MotionPreference';
import { useLanguage } from '../i18n/LanguageContext';
import { markMediaFailedAndGetFallback, resolveMediaUrl, useMediaCacheConfig } from '../utils/ossMedia';
import './PageHero.css';

type PageHeroProps = { title: string; english: string; image: string; centered?: boolean; className?: string; overlay?: string };
type FilmState = 'loading' | 'playing' | 'paused' | 'blocked' | 'error';
type PageFilm = ReturnType<typeof getPageFilm>;

export function PageHero(props: PageHeroProps) {
  const film = getPageFilm(window.location.pathname);
  return <PageHeroContent key={film ? `${film.key}|${film.src}|${film.poster}` : props.image} {...props} film={film} />;
}

function PageHeroContent({ title, english, image, centered = false, className = '', overlay = 'linear-gradient(90deg,#0006,#0002)', film }: PageHeroProps & { film: PageFilm }) {
  const { pick } = useLanguage();
  const mediaCache = useMediaCacheConfig();
  const [fallbackFilmSrc, setFallbackFilmSrc] = useState<string | null>(null);
  useEffect(() => { setFallbackFilmSrc(null); }, [film?.src]);
  const effectiveFilmSrc = film ? (fallbackFilmSrc ?? (resolveMediaUrl(film.src, { kind: 'video' }, mediaCache) || film.src)) : undefined;
  const banner = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { reduced, backgroundVideo, resumeBackgroundVideo } = useMotionPreference();
  const [hidden, setHidden] = useState(document.hidden);
  const [inView, setInView] = useState(true);
  const [pageActive, setPageActive] = useState(true);
  const [userPaused, setUserPaused] = useState(false);
  const [posterReady, setPosterReady] = useState(false);
  const [loadVideo, setLoadVideo] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [state, setState] = useState<FilmState>(reduced || document.hidden ? 'paused' : 'loading');
  const [showLoading, setShowLoading] = useState(false);
  const runtime = useRef({ alive: false, request: 0, failed: false, framed: false });
  const pending = useRef<(() => void) | null>(null);
  const canRun = Boolean(film) && !reduced && !hidden && inView && pageActive && !userPaused && backgroundVideo;
  useBackgroundVideoBudget(video, canRun && state === 'playing');
  const allowed = useRef(canRun);
  allowed.current = canRun;
  const needsRecovery = state === 'blocked' || state === 'error';
  const loadingVisible = showLoading && state === 'loading' && canRun;

  const cancelPending = useCallback(() => {
    runtime.current.request += 1;
    pending.current?.();
    pending.current = null;
  }, []);

  const failPlayback = useCallback((error?: unknown) => {
    if (!runtime.current.alive) return;
    cancelPending();
    video.current?.pause();
    runtime.current.failed = true;
    runtime.current.framed = false;
    setHasFrame(false);
    setState(error instanceof DOMException && error.name === 'NotAllowedError' ? 'blocked' : 'error');
  }, [cancelPending]);

  const start = useCallback((reload = false) => {
    const element = video.current;
    if (!element || !allowed.current || !element.getAttribute('src')) return;
    cancelPending();
    const current = runtime.current;
    const token = current.request;
    current.failed = false;
    let frameId: number | undefined;
    let rafId = 0;
    let finished = false;
    let playing = false;
    let frameReady = false;
    let useFrameCallback = typeof element.requestVideoFrameCallback === 'function';
    const stillCurrent = () => current.alive && token === current.request && allowed.current;
    const clean = () => {
      clearTimeout(timeout);
      if (frameId !== undefined && typeof element.cancelVideoFrameCallback === 'function') element.cancelVideoFrameCallback(frameId);
      cancelAnimationFrame(rafId);
      element.removeEventListener('loadeddata', fallback);
    };
    const commit = () => {
      if (finished || !playing || !frameReady || !stillCurrent()) return;
      finished = true;
      clean();
      pending.current = null;
      current.framed = true;
      setHasFrame(true);
      setState('playing');
    };
    const fallback = () => {
      if (useFrameCallback || !playing || finished) return;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = requestAnimationFrame(() => {
          frameReady = element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
          commit();
        });
      });
    };
    const fail = (error?: unknown) => {
      if (!finished && stillCurrent()) failPlayback(error);
    };
    const timeout = window.setTimeout(() => fail(), 15000);
    pending.current = () => { finished = true; clean(); };
    element.muted = true;
    element.defaultMuted = true;
    setState('loading');
    if (reload || element.error) {
      current.framed = false;
      setHasFrame(false);
      element.load();
    }
    element.addEventListener('loadeddata', fallback);
    if (useFrameCallback) {
      try { frameId = element.requestVideoFrameCallback(() => { frameReady = true; commit(); }); }
      catch { useFrameCallback = false; }
    }
    // Keep play() in the click task so recovery retains the browser's user gesture.
    try {
      void element.play().then(() => {
        if (!stillCurrent()) return;
        playing = true;
        fallback();
        commit();
      }).catch(fail);
    } catch (error) { fail(error); }
  }, [cancelPending, failPlayback]);

  useEffect(() => {
    runtime.current.alive = true;
    const element = video.current;
    const pause = () => { allowed.current = false; video.current?.pause(); };
    const update = () => {
      if (document.hidden) pause();
      setHidden(document.hidden);
    };
    const leave = () => { pause(); setPageActive(false); };
    const enter = () => setPageActive(true);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) pause();
      setInView(entry.isIntersecting);
    }, { threshold: 0.01, rootMargin: `-${Math.ceil(document.querySelector('header')?.getBoundingClientRect().height || 0)}px 0px 0px 0px` });
    if (banner.current) observer.observe(banner.current);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', enter);
    return () => {
      runtime.current.alive = false;
      allowed.current = false;
      cancelPending();
      element?.pause();
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', enter);
    };
  }, [cancelPending]);

  useEffect(() => {
    if (!film || !banner.current) return;
    const element = banner.current;
    const update = () => {
      const coverState = element.dataset.mediaState;
      if (coverState === 'ready' || coverState === 'error') setPosterReady(true);
    };
    update();
    // A stalled cover request must not prevent the video recovery path forever.
    const timeout = window.setTimeout(() => setPosterReady(true), 10000);
    const observer = new MutationObserver(update);
    observer.observe(element, { attributes: true, attributeFilter: ['data-media-state'] });
    return () => { clearTimeout(timeout); observer.disconnect(); };
  }, [film?.poster]);

  useEffect(() => {
    if (posterReady && canRun) setLoadVideo(true);
  }, [posterReady, canRun]);

  useEffect(() => {
    runtime.current.framed = false;
    setHasFrame(false);
  }, [film?.src]);

  useEffect(() => {
    if (canRun) {
      if (loadVideo) {
        if (!runtime.current.failed) start();
      } else setState('loading');
    } else {
      cancelPending();
      video.current?.pause();
      setState((value) => value === 'loading' || value === 'playing' ? 'paused' : value);
    }
  }, [canRun, loadVideo, start, cancelPending, film?.src]);

  useEffect(() => {
    setShowLoading(false);
    if (state !== 'loading' || !canRun) return;
    const timer = window.setTimeout(() => setShowLoading(true), 900);
    return () => clearTimeout(timer);
  }, [state, canRun]);

  useEffect(() => {
    if (!canRun || !loadVideo) return;
    let lastTime = video.current?.currentTime ?? 0;
    let lastProgress = performance.now();
    const timer = window.setInterval(() => {
      const element = video.current;
      if (!element || runtime.current.failed || !runtime.current.framed) { lastProgress = performance.now(); return; }
      if (Math.abs(element.currentTime - lastTime) > 0.02) {
        lastTime = element.currentTime;
        lastProgress = performance.now();
        setState((value) => value === 'loading' ? 'playing' : value);
      } else if (performance.now() - lastProgress > 12000) failPlayback();
      else if (performance.now() - lastProgress > 1500) setState('loading');
    }, 750);
    return () => clearInterval(timer);
  }, [canRun, loadVideo, failPlayback]);

  function explore() {
    const content = banner.current?.nextElementSibling;
    if (!content) return;
    const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
    window.scrollTo({ top: content.getBoundingClientRect().top + window.scrollY - headerHeight, behavior: reduced ? 'instant' : 'smooth' });
  }

  return <MediaBackground ref={banner} as="section" className={`page-banner${centered ? ' page-banner--centered' : ''} ${className}`} image={film?.poster || image} overlay={overlay} loading="eager" aria-labelledby="page-hero-heading" data-page-active={!hidden && !reduced && inView && pageActive} data-page-film={film?.key} data-video-state={film ? reduced ? 'paused' : state : undefined} data-video-visible={film ? hasFrame && !reduced && backgroundVideo && !needsRecovery : undefined}>
    {film && <>
      <video ref={video} className="page-banner__video" src={loadVideo ? effectiveFilmSrc : undefined} muted playsInline autoPlay={canRun && loadVideo && !needsRecovery} loop preload={loadVideo && canRun ? 'auto' : 'none'} disablePictureInPicture aria-hidden="true" tabIndex={-1} onPlaying={() => {
        if (allowed.current && runtime.current.framed && !runtime.current.failed) setState('playing');
      }} onWaiting={() => { if (allowed.current && !runtime.current.failed) setState('loading'); }} onError={(event) => {
        const cur = event.currentTarget.getAttribute('src') || undefined;
        if (cur) {
          const fb = markMediaFailedAndGetFallback(cur, film?.src);
          if (fb && fb !== cur) {
            setFallbackFilmSrc(fb);
            return;
          }
          failPlayback();
        }
      }} />
      <span className="page-banner__video-veil" style={{ background: overlay }} aria-hidden="true" />
      <div className="page-banner__video-status" data-visible={loadingVisible} role="status" aria-hidden={!loadingVisible}><span className="page-banner__video-spinner" aria-hidden="true" /><span>{pick('影像载入中', 'Loading video')}</span></div>
      {!reduced && <button className="page-banner__video-retry" type="button" onClick={() => {
        if (!backgroundVideo) {
          setUserPaused(false);
          resumeBackgroundVideo();
          allowed.current = !reduced && !hidden && inView && pageActive;
          runtime.current.failed = false;
          start(needsRecovery);
        } else if (needsRecovery) {
          setUserPaused(false);
          allowed.current = !reduced && !hidden && inView && pageActive;
          start(true);
        }
        else setUserPaused((value) => !value);
      }} aria-label={needsRecovery ? state === 'blocked' ? pick('播放背景影像', 'Play background video') : pick('重新播放背景影像', 'Replay background video') : userPaused || !backgroundVideo ? pick('继续背景影像', 'Resume background video') : pick('暂停背景影像', 'Pause background video')}>
        <svg viewBox="0 0 20 20" aria-hidden="true">{needsRecovery || userPaused || !backgroundVideo ? <path d="m7 4 9 6-9 6Z" /> : <path d="M5 4h3v12H5zm7 0h3v12h-3z" />}</svg>
        <span>{needsRecovery ? state === 'blocked' ? pick('播放影像', 'Play video') : pick('重新播放', 'Replay') : userPaused || !backgroundVideo ? pick('继续影像', 'Resume video') : pick('暂停影像', 'Pause video')}</span>
      </button>}
    </>}
    <div className="container page-banner__copy"><h1 id="page-hero-heading">{title}</h1><p>{english}</p></div>
    <button className="page-banner__explore" type="button" onClick={explore} aria-label={pick('向下查看页面内容', 'Explore page content')}><span>{pick('向下探索', 'Explore')}</span><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v15m-6-6 6 6 6-6" /></svg></button>
  </MediaBackground>;
}
