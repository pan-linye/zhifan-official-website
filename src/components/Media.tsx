import { forwardRef, useCallback, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ImgHTMLAttributes, type RefObject, type VideoHTMLAttributes } from 'react';
import { useMotionPreference } from './MotionPreference';
import { useLanguage } from '../i18n/LanguageContext';
import { markMediaFailedAndGetFallback, resolveMediaUrl, useMediaCacheConfig } from '../utils/ossMedia';
import './Media.css';

type MediaState = 'pending' | 'loading' | 'ready' | 'error';
type Loading = 'eager' | 'lazy';

const decodedImageCache = new Set<string>();
const decodedImageLimit = 240;

function markImageDecoded(src: string | undefined) {
  if (!src) return;
  if (decodedImageCache.has(src)) return;
  if (decodedImageCache.size >= decodedImageLimit) {
    const oldest = decodedImageCache.values().next().value;
    if (oldest) decodedImageCache.delete(oldest);
  }
  decodedImageCache.add(src);
}

export function isImageDecoded(src: string | undefined): boolean {
  if (!src) return false;
  const resolved = resolveMediaUrl(src, { kind: 'image' });
  return Boolean(decodedImageCache.has(src) || (resolved && decodedImageCache.has(resolved)));
}

export function preloadAndDecodeImage(src: string | undefined): void {
  if (!src || typeof Image === 'undefined') return;
  const target = resolveMediaUrl(src, { kind: 'image' }) || src;
  if (decodedImageCache.has(target)) return;
  const img = new Image();
  img.decoding = 'async';
  img.onload = async () => {
    try { await img.decode(); } catch { /* Formats without decode() still loaded cleanly. */ }
    markImageDecoded(target);
    markImageDecoded(src);
  };
  img.onerror = () => {
    const fb = markMediaFailedAndGetFallback(target, src);
    if (fb && fb !== target) preloadAndDecodeImage(fb);
  };
  img.src = target;
}

// Reserve the frame first. Lazy media receives a source only near the viewport.
function useMediaViewport(ref: RefObject<HTMLElement | null>, loading: Loading, loadWhen = true, preDecoded = false) {
  const eager = loadWhen && (loading === 'eager' || preDecoded);
  const [near, setNear] = useState(eager);
  const [visible, setVisible] = useState(eager);
  const [started, setStarted] = useState(eager);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const approach = near ? null : new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNear(true); approach?.disconnect(); }
    }, { rootMargin: '300px' });
    const visibility = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    approach?.observe(element);
    visibility.observe(element);
    return () => { approach?.disconnect(); visibility.disconnect(); };
  }, [ref, near]);
  useEffect(() => {
    if (loadWhen && (loading === 'eager' || preDecoded || near)) setStarted(true);
  }, [loading, loadWhen, preDecoded, near]);
  return { active: started, visible };
}

function useIndependentFrame(ref: RefObject<HTMLElement | null>) {
  const [independent, setIndependent] = useState(false);
  useEffect(() => { setIndependent(!ref.current?.parentElement?.closest('a,button')); }, [ref]);
  return independent;
}

function FrameStatus({ state, retry, label, showRetry }: { state: MediaState; retry: () => void; label: string; showRetry: boolean }) {
  const { pick } = useLanguage();
  return <>
    <span className="media-frame__placeholder" aria-hidden="true"><span className="media-frame__spinner" /></span>
    <span className="media-frame__error" data-visible={state === 'error'} aria-hidden={state !== 'error'} inert={state !== 'error'} role={state === 'error' && label ? 'status' : undefined}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 15l5-5 5 5 3-3 3 3M15 8h.01" /></svg>
      <span>{label || pick('图片暂时无法加载', 'Image unavailable')}</span>
      {showRetry && <button type="button" className="media-frame__retry" onClick={(event) => { event.preventDefault(); event.stopPropagation(); retry(); }}>{pick('重新加载', 'Reload')}</button>}
    </span>
  </>;
}

type MediaImageProps = ImgHTMLAttributes<HTMLImageElement> & { loadWhen?: boolean; showRetry?: boolean };

function ImageResource({ className = '', style, src, srcSet, width, height, loading = 'lazy', loadWhen = true, showRetry = true, onLoad, onError, alt = '', ...props }: MediaImageProps) {
  const { pick } = useLanguage();
  const mediaCache = useMediaCacheConfig();
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);
  const effectiveSrc = fallbackSrc ?? resolveMediaUrl(src, { width: typeof width === 'number' || typeof width === 'string' ? width : undefined, kind: 'image' }, mediaCache);
  const frame = useRef<HTMLSpanElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const cached = isImageDecoded(effectiveSrc) && !srcSet;
  const { active, visible } = useMediaViewport(frame, loading, loadWhen, cached);
  const independent = useIndependentFrame(frame);
  const [state, setState] = useState<MediaState>(() => (cached && loadWhen ? 'ready' : 'pending'));
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const reveal = useCallback(async (element: HTMLImageElement) => {
    const request = generation.current;
    if (!element.naturalWidth) return;
    try { await element.decode(); } catch { /* Some SVGs decode via the load event only. */ }
    if (request === generation.current && element === image.current && element.naturalWidth) {
      markImageDecoded(effectiveSrc);
      markImageDecoded(src);
      setState('ready');
    }
  }, [effectiveSrc, src]);
  useEffect(() => {
    generation.current += 1;
    if (!active) return;
    if (isImageDecoded(effectiveSrc) && !srcSet && attempt === 0) {
      setState('ready');
      return () => { generation.current += 1; };
    }
    const element = image.current;
    if (element?.complete && element.naturalWidth) {
      void reveal(element);
    } else {
      setState('loading');
    }
    return () => { generation.current += 1; };
  }, [active, attempt, reveal, effectiveSrc, srcSet]);
  const ratio = Number(width) > 0 && Number(height) > 0 ? `${width} / ${height}` : undefined;
  return <span ref={frame} className={`media-frame ${className}`} style={{ aspectRatio: ratio, ...style }} data-media-state={state} data-media-visible={visible} aria-busy={state === 'loading'}>
    <FrameStatus state={state} retry={() => { setFallbackSrc(null); setAttempt((value) => value + 1); }} label={alt ? pick(`${alt}暂时无法加载`, `${alt} unavailable`) : ''} showRetry={showRetry && independent} />
    <img {...props} key={`${attempt}|${effectiveSrc || ''}`} ref={image} className="media-frame__image" src={active ? effectiveSrc : undefined} srcSet={active ? srcSet : undefined} width={width} height={height} alt={alt} loading="eager" decoding="async" onLoad={(event) => { onLoad?.(event); void reveal(event.currentTarget); }} onError={(event) => {
      const fb = markMediaFailedAndGetFallback(effectiveSrc, src);
      if (fb && fb !== effectiveSrc) {
        setFallbackSrc(fb);
        setState('loading');
        return;
      }
      setState('error');
      onError?.(event);
    }} />
  </span>;
}

export function MediaImage(props: MediaImageProps) {
  return <ImageResource key={`${props.src || ''}|${props.srcSet || ''}`} {...props} />;
}

function useDecodedImage(src: string | undefined, active: boolean, attempt = 0) {
  const mediaCache = useMediaCacheConfig();
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const effectiveSrc = fallbackUrl ?? resolveMediaUrl(src, { kind: 'image' }, mediaCache);
  const cached = isImageDecoded(effectiveSrc) && attempt === 0;
  const [result, setResult] = useState<{ src?: string; attempt: number; state: MediaState }>(() => (
    cached && active ? { src: effectiveSrc, attempt, state: 'ready' } : { attempt, state: 'pending' }
  ));
  useEffect(() => { setFallbackUrl(null); }, [src]);
  useEffect(() => {
    if (!active || !effectiveSrc) return;
    if (isImageDecoded(effectiveSrc) && attempt === 0) {
      setResult((prev) => (prev.src === effectiveSrc && prev.attempt === attempt && prev.state === 'ready' ? prev : { src: effectiveSrc, attempt, state: 'ready' }));
      return;
    }
    let cancelled = false;
    const image = new Image();
    image.decoding = 'async';
    setResult({ src: effectiveSrc, attempt, state: 'loading' });
    image.onload = async () => {
      try { await image.decode(); } catch { /* Successful load is enough for formats without decode support. */ }
      markImageDecoded(effectiveSrc);
      markImageDecoded(src);
      if (!cancelled) setResult({ src: effectiveSrc, attempt, state: 'ready' });
    };
    image.onerror = () => {
      if (cancelled) return;
      const fb = markMediaFailedAndGetFallback(effectiveSrc, src);
      if (fb && fb !== effectiveSrc) {
        setFallbackUrl(fb);
        return;
      }
      setResult({ src: effectiveSrc, attempt, state: 'error' });
    };
    image.src = effectiveSrc;
    return () => { cancelled = true; image.onload = null; image.onerror = null; };
  }, [effectiveSrc, src, active, attempt]);
  return {
    state: cached && active ? ('ready' as MediaState) : (result.src === effectiveSrc && result.attempt === attempt ? result.state : ('pending' as MediaState)),
    resolvedSrc: effectiveSrc,
  };
}

type MediaVideoProps = VideoHTMLAttributes<HTMLVideoElement> & { loadWhen?: boolean; showRetry?: boolean };

function useVideoVisibilityPlayback(ref: RefObject<HTMLVideoElement | null>, visible: boolean, automatic: boolean, reduced: boolean) {
  const latest = useRef({ visible, automatic, reduced });
  latest.current = { visible, automatic, reduced };
  const sync = useRef<() => void>(() => {});

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let activePage = true;
    let resume = false;
    let systemPauses = 0;
    const allowed = () => latest.current.visible && !document.hidden && activePage && (!latest.current.automatic || !latest.current.reduced);
    const suspend = () => {
      if (element.paused || element.ended) return;
      resume = true;
      // pause events are queued; count our calls so a later user pause still wins.
      systemPauses += 1;
      element.pause();
    };
    const update = () => {
      if (!allowed()) { suspend(); return; }
      if (!resume || element.ended || element.error) return;
      resume = false;
      // A blocked resume leaves the native controls available for a fresh gesture.
      void element.play().catch(() => {});
    };
    const play = () => {
      if (!allowed()) suspend();
      else resume = false;
    };
    const pause = () => {
      if (systemPauses > 0) systemPauses -= 1;
      else resume = false;
    };
    const reset = () => { resume = false; systemPauses = 0; };
    const leave = () => { activePage = false; update(); };
    const enter = () => { activePage = true; update(); };
    sync.current = update;
    element.addEventListener('play', play);
    element.addEventListener('pause', pause);
    element.addEventListener('ended', reset);
    element.addEventListener('error', reset);
    element.addEventListener('emptied', reset);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', enter);
    update();
    return () => {
      sync.current = () => {};
      reset();
      element.removeEventListener('play', play);
      element.removeEventListener('pause', pause);
      element.removeEventListener('ended', reset);
      element.removeEventListener('error', reset);
      element.removeEventListener('emptied', reset);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', enter);
      element.pause();
    };
  }, [ref]);

  useEffect(() => { sync.current(); }, [visible, automatic, reduced]);
}

export const MediaVideo = forwardRef<HTMLVideoElement, MediaVideoProps>(function MediaVideo({ className = '', style, src, poster, width, height, preload = 'none', loadWhen = true, showRetry = true, onLoadedData, onCanPlay, onWaiting, onStalled, onPlaying, onError, onLoadStart, onEmptied, ...props }, forwardedRef) {
  const { pick } = useLanguage();
  const mediaCache = useMediaCacheConfig();
  const [fallbackVideoSrc, setFallbackVideoSrc] = useState<string | null>(null);
  useEffect(() => { setFallbackVideoSrc(null); }, [src]);
  const effectiveVideoSrc = fallbackVideoSrc ?? resolveMediaUrl(src, { kind: 'video' }, mediaCache);
  const frame = useRef<HTMLSpanElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { active, visible } = useMediaViewport(frame, 'lazy', loadWhen);
  const { reduced } = useMotionPreference();
  useVideoVisibilityPlayback(video, visible, Boolean(props.autoPlay), reduced);
  const independent = useIndependentFrame(frame);
  const [attempt, setAttempt] = useState(0);
  const { state: posterState, resolvedSrc: resolvedPoster } = useDecodedImage(poster, active, attempt);
  const [status, setStatus] = useState({ src: effectiveVideoSrc, frameReady: false, buffering: false, error: false });
  const current = status.src === effectiveVideoSrc ? status : { src: effectiveVideoSrc, frameReady: false, buffering: false, error: false };
  const canLoadVideo = active && (!poster || posterState === 'ready' || posterState === 'error');
  const ready = current.frameReady || posterState === 'ready';
  const idle = canLoadVideo && preload === 'none' && !props.autoPlay && !current.buffering;
  const state: MediaState = current.error ? 'error' : (ready || idle) && !current.buffering ? 'ready' : active ? 'loading' : 'pending';
  const update = (patch: Partial<typeof status>) => setStatus((value) => ({ ...(value.src === effectiveVideoSrc ? value : { src: effectiveVideoSrc, frameReady: false, buffering: false, error: false }), ...patch }));
  const ratio = Number(width) > 0 && Number(height) > 0 ? `${width} / ${height}` : undefined;
  function retry() {
    setFallbackVideoSrc(null);
    update({ error: false, buffering: false, frameReady: false });
    if (posterState === 'error') setAttempt((value) => value + 1);
    const element = video.current;
    if (element) { element.load(); void element.play().catch((error: DOMException) => { if (error.name !== 'AbortError') update({ error: true }); }); }
  }
  return <span ref={frame} className={`media-frame media-frame--video ${className}`} style={{ aspectRatio: ratio, ...style }} data-media-state={state} data-media-visible={visible} data-video-state={current.error ? 'error' : current.buffering ? 'buffering' : current.frameReady ? 'playable' : ready ? 'poster' : 'pending'} aria-busy={state === 'loading'}>
    <FrameStatus state={state} retry={retry} label={pick('视频暂时无法播放', 'Video unavailable')} showRetry={showRetry && independent} />
    <video {...props} ref={(element) => { video.current = element; if (typeof forwardedRef === 'function') forwardedRef(element); else if (forwardedRef) forwardedRef.current = element; }} className="media-frame__video" src={active ? effectiveVideoSrc : undefined} autoPlay={canLoadVideo && props.autoPlay && !reduced} poster={posterState === 'ready' ? resolvedPoster : undefined} width={width} height={height} preload={canLoadVideo ? preload : 'none'} data-media-ready={ready} data-media-controls={Boolean(props.controls)} onLoadStart={(event) => { update({ buffering: preload !== 'none' || Boolean(props.autoPlay) }); onLoadStart?.(event); }} onLoadedData={(event) => { update({ frameReady: true, buffering: false, error: false }); onLoadedData?.(event); }} onCanPlay={(event) => { update({ frameReady: true, buffering: false }); onCanPlay?.(event); }} onWaiting={(event) => { update({ buffering: true }); onWaiting?.(event); }} onStalled={(event) => { if (!event.currentTarget.paused && event.currentTarget.readyState < 3) update({ buffering: true }); onStalled?.(event); }} onPlaying={(event) => { update({ frameReady: true, buffering: false }); onPlaying?.(event); }} onError={(event) => {
      if (event.currentTarget.getAttribute('src')) {
        const fb = markMediaFailedAndGetFallback(effectiveVideoSrc, src);
        if (fb && fb !== effectiveVideoSrc) {
          setFallbackVideoSrc(fb);
          return;
        }
        update({ error: true, buffering: false });
        onError?.(event);
      }
    }} onEmptied={(event) => { update({ frameReady: false, buffering: false, error: false }); onEmptied?.(event); }} />
  </span>;
});

type MediaBackgroundProps = HTMLAttributes<HTMLElement> & { as?: 'div' | 'section'; image: string; overlay?: string; loading?: Loading };

export const MediaBackground = forwardRef<HTMLElement, MediaBackgroundProps>(function MediaBackground({ as: Tag = 'div', image, overlay, loading = 'lazy', className = '', style, children, ...props }, forwardedRef) {
  const frame = useRef<HTMLElement>(null);
  const { active, visible } = useMediaViewport(frame, loading);
  const [attempt, setAttempt] = useState(0);
  const { state, resolvedSrc } = useDecodedImage(image, active, attempt);
  const backgroundStyle: CSSProperties = { backgroundImage: state === 'ready' && resolvedSrc ? `url(${JSON.stringify(resolvedSrc)})` : undefined };
  return <Tag {...props} ref={(element) => { frame.current = element; if (typeof forwardedRef === 'function') forwardedRef(element); else if (forwardedRef) forwardedRef.current = element; }} className={`media-background ${className}`} style={style} data-media-state={state} data-media-visible={visible}>
    <span className="media-frame media-background__frame" aria-hidden="true" data-media-state={state} data-media-visible={visible}>
      <FrameStatus state={state} retry={() => setAttempt((value) => value + 1)} label="" showRetry={false} />
      <span className="media-background__image" style={backgroundStyle} />
      {overlay && <span className="media-background__overlay" style={{ background: overlay }} />}
    </span>
    {children}
  </Tag>;
});
