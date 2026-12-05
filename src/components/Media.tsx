import { forwardRef, useCallback, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ImgHTMLAttributes, type RefObject, type VideoHTMLAttributes } from 'react';
import { useMotionPreference } from './MotionPreference';
import './Media.css';

type MediaState = 'pending' | 'loading' | 'ready' | 'error';
type Loading = 'eager' | 'lazy';

// Reserve the frame first. Lazy media receives a source only near the viewport.
function useMediaViewport(ref: RefObject<HTMLElement | null>, loading: Loading, loadWhen = true) {
  const [near, setNear] = useState(false);
  const [visible, setVisible] = useState(false);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const approach = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNear(true); approach.disconnect(); }
    }, { rootMargin: '240px' });
    const visibility = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    approach.observe(element);
    visibility.observe(element);
    return () => { approach.disconnect(); visibility.disconnect(); };
  }, [ref]);
  useEffect(() => {
    if (loadWhen && (loading === 'eager' || near)) setStarted(true);
  }, [loading, loadWhen, near]);
  return { active: started, visible };
}

function useIndependentFrame(ref: RefObject<HTMLElement | null>) {
  const [independent, setIndependent] = useState(false);
  useEffect(() => { setIndependent(!ref.current?.parentElement?.closest('a,button')); }, [ref]);
  return independent;
}

function FrameStatus({ state, retry, label, showRetry }: { state: MediaState; retry: () => void; label: string; showRetry: boolean }) {
  return <>
    <span className="media-frame__placeholder" aria-hidden="true"><span className="media-frame__spinner" /></span>
    <span className="media-frame__error" data-visible={state === 'error'} aria-hidden={state !== 'error'} inert={state !== 'error'} role={state === 'error' && label ? 'status' : undefined}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 15l5-5 5 5 3-3 3 3M15 8h.01" /></svg>
      <span>{label || '图片暂时无法加载'}</span>
      {showRetry && <button type="button" className="media-frame__retry" onClick={(event) => { event.preventDefault(); event.stopPropagation(); retry(); }}>重新加载</button>}
    </span>
  </>;
}

type MediaImageProps = ImgHTMLAttributes<HTMLImageElement> & { loadWhen?: boolean; showRetry?: boolean };

function ImageResource({ className = '', style, src, srcSet, width, height, loading = 'lazy', loadWhen = true, showRetry = true, onLoad, onError, alt = '', ...props }: MediaImageProps) {
  const frame = useRef<HTMLSpanElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const { active, visible } = useMediaViewport(frame, loading, loadWhen);
  const independent = useIndependentFrame(frame);
  const [state, setState] = useState<MediaState>('pending');
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const reveal = useCallback(async (element: HTMLImageElement) => {
    const request = generation.current;
    if (!element.naturalWidth) return;
    try { await element.decode(); } catch { /* Some SVGs decode via the load event only. */ }
    if (request === generation.current && element === image.current && element.naturalWidth) setState('ready');
  }, []);
  useEffect(() => {
    generation.current += 1;
    if (!active) return;
    setState('loading');
    const element = image.current;
    if (element?.complete && element.naturalWidth) void reveal(element);
    return () => { generation.current += 1; };
  }, [active, attempt, reveal]);
  const ratio = Number(width) > 0 && Number(height) > 0 ? `${width} / ${height}` : undefined;
  return <span ref={frame} className={`media-frame ${className}`} style={{ aspectRatio: ratio, ...style }} data-media-state={state} data-media-visible={visible} aria-busy={state === 'loading'}>
    <FrameStatus state={state} retry={() => setAttempt((value) => value + 1)} label={alt ? `${alt}暂时无法加载` : ''} showRetry={showRetry && independent} />
    <img {...props} key={attempt} ref={image} className="media-frame__image" src={active ? src : undefined} srcSet={active ? srcSet : undefined} width={width} height={height} alt={alt} loading="eager" decoding="async" onLoad={(event) => { onLoad?.(event); void reveal(event.currentTarget); }} onError={(event) => { setState('error'); onError?.(event); }} />
  </span>;
}

export function MediaImage(props: MediaImageProps) {
  return <ImageResource key={`${props.src || ''}|${props.srcSet || ''}`} {...props} />;
}

function useDecodedImage(src: string | undefined, active: boolean, attempt = 0) {
  const [result, setResult] = useState<{ src?: string; attempt: number; state: MediaState }>({ attempt, state: 'pending' });
  useEffect(() => {
    if (!active || !src) return;
    let cancelled = false;
    const image = new Image();
    image.decoding = 'async';
    setResult({ src, attempt, state: 'loading' });
    image.onload = async () => {
      try { await image.decode(); } catch { /* Successful load is enough for formats without decode support. */ }
      if (!cancelled) setResult({ src, attempt, state: 'ready' });
    };
    image.onerror = () => { if (!cancelled) setResult({ src, attempt, state: 'error' }); };
    image.src = src;
    return () => { cancelled = true; image.onload = null; image.onerror = null; };
  }, [src, active, attempt]);
  return result.src === src && result.attempt === attempt ? result.state : 'pending';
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
  const frame = useRef<HTMLSpanElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { active, visible } = useMediaViewport(frame, 'lazy', loadWhen);
  const { reduced } = useMotionPreference();
  useVideoVisibilityPlayback(video, visible, Boolean(props.autoPlay), reduced);
  const independent = useIndependentFrame(frame);
  const [attempt, setAttempt] = useState(0);
  const posterState = useDecodedImage(poster, active, attempt);
  const [status, setStatus] = useState({ src, frameReady: false, buffering: false, error: false });
  const current = status.src === src ? status : { src, frameReady: false, buffering: false, error: false };
  const canLoadVideo = active && (!poster || posterState === 'ready' || posterState === 'error');
  const ready = current.frameReady || posterState === 'ready';
  const idle = canLoadVideo && preload === 'none' && !props.autoPlay && !current.buffering;
  const state: MediaState = current.error ? 'error' : (ready || idle) && !current.buffering ? 'ready' : active ? 'loading' : 'pending';
  const update = (patch: Partial<typeof status>) => setStatus((value) => ({ ...(value.src === src ? value : { src, frameReady: false, buffering: false, error: false }), ...patch }));
  const ratio = Number(width) > 0 && Number(height) > 0 ? `${width} / ${height}` : undefined;
  function retry() {
    update({ error: false, buffering: false, frameReady: false });
    if (posterState === 'error') setAttempt((value) => value + 1);
    const element = video.current;
    if (element) { element.load(); void element.play().catch((error: DOMException) => { if (error.name !== 'AbortError') update({ error: true }); }); }
  }
  return <span ref={frame} className={`media-frame media-frame--video ${className}`} style={{ aspectRatio: ratio, ...style }} data-media-state={state} data-media-visible={visible} data-video-state={current.error ? 'error' : current.buffering ? 'buffering' : current.frameReady ? 'playable' : ready ? 'poster' : 'pending'} aria-busy={state === 'loading'}>
    <FrameStatus state={state} retry={retry} label="视频暂时无法播放" showRetry={showRetry && independent} />
    <video {...props} ref={(element) => { video.current = element; if (typeof forwardedRef === 'function') forwardedRef(element); else if (forwardedRef) forwardedRef.current = element; }} className="media-frame__video" src={active ? src : undefined} autoPlay={canLoadVideo && props.autoPlay && !reduced} poster={posterState === 'ready' ? poster : undefined} width={width} height={height} preload={canLoadVideo ? preload : 'none'} data-media-ready={ready} data-media-controls={Boolean(props.controls)} onLoadStart={(event) => { update({ buffering: preload !== 'none' || Boolean(props.autoPlay) }); onLoadStart?.(event); }} onLoadedData={(event) => { update({ frameReady: true, buffering: false, error: false }); onLoadedData?.(event); }} onCanPlay={(event) => { update({ frameReady: true, buffering: false }); onCanPlay?.(event); }} onWaiting={(event) => { update({ buffering: true }); onWaiting?.(event); }} onStalled={(event) => { if (!event.currentTarget.paused && event.currentTarget.readyState < 3) update({ buffering: true }); onStalled?.(event); }} onPlaying={(event) => { update({ frameReady: true, buffering: false }); onPlaying?.(event); }} onError={(event) => { if (event.currentTarget.getAttribute('src')) { update({ error: true, buffering: false }); onError?.(event); } }} onEmptied={(event) => { update({ frameReady: false, buffering: false, error: false }); onEmptied?.(event); }} />
  </span>;
});

type MediaBackgroundProps = HTMLAttributes<HTMLElement> & { as?: 'div' | 'section'; image: string; overlay?: string; loading?: Loading };

export const MediaBackground = forwardRef<HTMLElement, MediaBackgroundProps>(function MediaBackground({ as: Tag = 'div', image, overlay, loading = 'lazy', className = '', style, children, ...props }, forwardedRef) {
  const frame = useRef<HTMLElement>(null);
  const { active, visible } = useMediaViewport(frame, loading);
  const [attempt, setAttempt] = useState(0);
  const state = useDecodedImage(image, active, attempt);
  const backgroundStyle: CSSProperties = { backgroundImage: state === 'ready' ? `url(${JSON.stringify(image)})` : undefined };
  return <Tag {...props} ref={(element) => { frame.current = element; if (typeof forwardedRef === 'function') forwardedRef(element); else if (forwardedRef) forwardedRef.current = element; }} className={`media-background ${className}`} style={style} data-media-state={state} data-media-visible={visible}>
    <span className="media-frame media-background__frame" aria-hidden="true" data-media-state={state} data-media-visible={visible}>
      <FrameStatus state={state} retry={() => setAttempt((value) => value + 1)} label="" showRetry={false} />
      <span className="media-background__image" style={backgroundStyle} />
      {overlay && <span className="media-background__overlay" style={{ background: overlay }} />}
    </span>
    {children}
  </Tag>;
});
