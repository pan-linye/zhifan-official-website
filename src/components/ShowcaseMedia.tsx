import { useCallback, useEffect, useRef, useState } from 'react';
import { MediaImage } from './Media';
import { useBackgroundVideoBudget, useMotionPreference } from './MotionPreference';
import { useLanguage } from '../i18n/LanguageContext';
import { markMediaFailedAndGetFallback, resolveMediaUrl, useMediaCacheConfig } from '../utils/ossMedia';
import './showcase-media.css';

type ShowcaseMediaProps = {
  src: string;
  alt: string;
  video?: string;
  active?: boolean;
  className?: string;
  width?: number;
  height?: number;
};

type PlaybackState = 'idle' | 'loading' | 'playing' | 'paused' | 'blocked' | 'error';

// Keep an empty video element available for a direct playback gesture. Its source
// and decoder exist only while this visible demonstration is allowed to run.
function ShowcasePlayback({ source, eligible }: { source: string; eligible: boolean }) {
  const { pick } = useLanguage();
  const mediaCache = useMediaCacheConfig();
  const [fallbackSource, setFallbackSource] = useState<string | null>(null);
  useEffect(() => { setFallbackSource(null); }, [source]);
  const effectiveSource = fallbackSource ?? (resolveMediaUrl(source, { kind: 'video' }, mediaCache) || source);
  const video = useRef<HTMLVideoElement>(null);
  const runtime = useRef({ alive: true, request: 0, failed: false, position: 0 });
  const pending = useRef<(() => void) | null>(null);
  const [paused, setPaused] = useState(false);
  const [state, setState] = useState<PlaybackState>('idle');
  const [hasFrame, setHasFrame] = useState(false);
  const { backgroundVideo, resumeBackgroundVideo } = useMotionPreference();
  const canRun = eligible && !paused && backgroundVideo;
  const allowed = useRef(canRun);
  allowed.current = canRun;
  const available = useRef(eligible);
  available.current = eligible;
  useBackgroundVideoBudget(video, canRun && state === 'playing');

  const cancelPending = useCallback(() => {
    runtime.current.request += 1;
    pending.current?.();
    pending.current = null;
  }, []);

  const release = useCallback((element = video.current) => {
    cancelPending();
    if (!element) return;
    element.pause();
    element.preload = 'none';
    if (!element.hasAttribute('src')) return;
    runtime.current.position = element.ended ? 0 : element.currentTime;
    element.removeAttribute('src');
    element.load();
  }, [cancelPending]);

  const fail = useCallback((blocked = false) => {
    if (!runtime.current.alive) return;
    runtime.current.failed = true;
    release();
    setHasFrame(false);
    setState(blocked ? 'blocked' : 'error');
  }, [release]);

  const start = useCallback(() => {
    const element = video.current;
    if (!element || !allowed.current || !available.current || document.hidden) return;
    cancelPending();
    const current = runtime.current;
    const request = current.request;
    current.failed = false;
    let frameId: number | undefined;
    let animationFrame = 0;
    let finished = false;
    let playing = false;
    let frameReady = false;
    let frameCallback = typeof element.requestVideoFrameCallback === 'function';
    const isCurrent = () => current.alive && request === current.request && allowed.current
      && available.current && !document.hidden && video.current === element;
    const clean = () => {
      window.clearTimeout(timeout);
      if (frameId !== undefined && typeof element.cancelVideoFrameCallback === 'function') element.cancelVideoFrameCallback(frameId);
      cancelAnimationFrame(animationFrame);
      element.removeEventListener('loadeddata', fallback);
      element.removeEventListener('loadedmetadata', restorePosition);
    };
    const commit = () => {
      if (finished || !playing || !frameReady || !isCurrent()) return;
      finished = true;
      clean();
      pending.current = null;
      setHasFrame(true);
      setState('playing');
    };
    const fallback = () => {
      if (frameCallback || !playing || finished) return;
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(() => {
        frameReady = element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
        commit();
      });
    };
    const reject = (error?: unknown) => {
      if (finished || !isCurrent()) return;
      fail(error instanceof DOMException && error.name === 'NotAllowedError');
    };
    const restorePosition = () => {
      if (!isCurrent() || !Number.isFinite(current.position) || current.position <= 0) return;
      try { element.currentTime = Number.isFinite(element.duration) ? Math.min(current.position, Math.max(0, element.duration - .05)) : current.position; }
      catch (error) { reject(error); }
    };
    const timeout = window.setTimeout(() => reject(), 15000);
    pending.current = () => { finished = true; clean(); };
    element.muted = true;
    element.defaultMuted = true;
    element.preload = 'auto';
    setHasFrame(false);
    setState('loading');
    element.addEventListener('loadeddata', fallback);
    // A manual retry must reach play() in this click task, rather than waiting
    // for a state-driven mount, a poster request or an asynchronous effect.
    try {
      if (element.getAttribute('src') !== effectiveSource) {
        element.src = effectiveSource;
        if (element.readyState >= HTMLMediaElement.HAVE_METADATA) restorePosition();
        else element.addEventListener('loadedmetadata', restorePosition, { once: true });
      } else if (element.error) element.load();
      if (!isCurrent()) return;
      if (frameCallback) {
        try { frameId = element.requestVideoFrameCallback(() => { frameReady = true; commit(); }); }
        catch { frameCallback = false; }
      }
      void element.play().then(() => {
        if (!isCurrent()) return;
        playing = true;
        fallback();
        commit();
      }).catch(reject);
    } catch (error) { reject(error); }
  }, [cancelPending, fail, effectiveSource]);

  useEffect(() => {
    runtime.current.alive = true;
    const element = video.current;
    return () => {
      runtime.current.alive = false;
      allowed.current = false;
      release(element);
    };
  }, [release]);

  useEffect(() => {
    allowed.current = canRun;
    if (canRun) {
      if (!runtime.current.failed && !pending.current) start();
    } else {
      release();
      setHasFrame(false);
      setState((current) => current === 'loading' || current === 'playing' ? 'paused' : current);
    }
  }, [canRun, release, start]);

  const running = canRun && (state === 'loading' || state === 'playing');
  const needsAction = eligible && (paused || !backgroundVideo || state === 'blocked' || state === 'error');
  const controlVisible = needsAction || running;
  const label = running
    ? state === 'loading' ? pick('取消载入演示', 'Cancel loading') : pick('暂停演示', 'Pause demo')
    : state === 'error' ? pick('重试播放', 'Retry') : pick('播放演示', 'Play demo');
  const toggle = () => {
    if (!available.current || document.hidden) return;
    if (running) {
      allowed.current = false;
      setPaused(true);
      release();
      setHasFrame(false);
      setState('paused');
      return;
    }
    resumeBackgroundVideo();
    setPaused(false);
    allowed.current = true;
    start();
  };

  return <div className="showcase-media__playback" data-state={state} data-running={running}>
    <video ref={video} className="showcase-media__video" data-visible={hasFrame && canRun} muted playsInline loop preload="none" disablePictureInPicture aria-hidden="true" tabIndex={-1} onError={(event) => {
      if (allowed.current && available.current && !document.hidden && event.currentTarget === video.current && event.currentTarget.hasAttribute('src') && event.currentTarget.error) {
        const cur = event.currentTarget.getAttribute('src') || undefined;
        const fb = markMediaFailedAndGetFallback(cur, source);
        if (fb && fb !== cur) {
          setFallbackSource(fb);
          return;
        }
        fail();
      }
    }} />
    {eligible && <button type="button" className="showcase-media__control" data-visible={controlVisible} onClick={toggle} aria-label={label} disabled={!controlVisible}>
      {state === 'loading' && running ? <span className="showcase-media__spinner" aria-hidden="true" /> : <svg viewBox="0 0 20 20" aria-hidden="true">{running ? <path d="M5 4h3v12H5zm7 0h3v12h-3z" /> : <path d="m7 4 9 6-9 6Z" />}</svg>}
      <span>{running ? state === 'loading' ? pick('载入中', 'Loading') : pick('暂停', 'Pause') : label}</span>
    </button>}
    <span className="showcase-media__announcement" role="status">{eligible && state === 'loading' ? pick('正在载入演示', 'Loading demo') : eligible && state === 'error' ? pick('演示暂时无法播放，可重试', 'Demo unavailable, click to retry') : eligible && state === 'blocked' ? pick('点击播放演示', 'Click to play demo') : ''}</span>
  </div>;
}

// A full-quality still reserves the frame; visible demonstrations play once
// the cover is decoded, and offscreen media release their decoding resources.
export function ShowcaseMedia({ src, alt, video, active = true, className = '', width = 1600, height = 1000 }: ShowcaseMediaProps) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [decodedPoster, setDecodedPoster] = useState<string>();
  const { reduced } = useMotionPreference();
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .08, rootMargin: `-${Math.ceil(document.querySelector('header')?.getBoundingClientRect().height || 0)}px 0px 0px 0px` });
    observer.observe(element);
    const visibility = () => setHidden(document.hidden);
    const leave = () => setHidden(true);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', visibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', visibility);
    };
  }, []);
  useEffect(() => {
    const frame = root.current?.querySelector<HTMLElement>(':scope > .media-frame');
    if (!frame) return;
    const update = () => {
      if (frame.dataset.mediaState === 'ready' || frame.dataset.mediaState === 'error') setDecodedPoster(src);
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(frame, { attributes: true, attributeFilter: ['data-media-state'] });
    return () => observer.disconnect();
  }, [src]);
  return <div ref={root} className={`showcase-media ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
    <MediaImage src={src} alt={alt} width={width} height={height} loading="lazy" loadWhen={active} />
    {video && <ShowcasePlayback key={video} source={video} eligible={active && visible && !hidden && !reduced && decodedPoster === src} />}
  </div>;
}
