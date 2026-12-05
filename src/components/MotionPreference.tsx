import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

type MotionMode = 'full' | 'reduced';
const storageKey = 'website-motion';
type PerformanceTier = 'balanced' | 'lite';
const performanceKey = 'website-performance-lite-until';
const MotionContext = createContext({ reduced: true, toggle: () => {}, performance: 'balanced' as PerformanceTier, backgroundVideo: true, resumeBackgroundVideo: () => {}, easeWorkload: () => {}, suspendBackgroundVideo: () => {} });

function initialPerformance(): PerformanceTier {
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  const lowCapacity = (device.hardwareConcurrency > 0 && device.hardwareConcurrency <= 4) || (device.deviceMemory !== undefined && device.deviceMemory <= 4);
  if (lowCapacity || device.connection?.saveData || /^(slow-)?2g$/.test(device.connection?.effectiveType || '')) return 'lite';
  try { if (Number(sessionStorage.getItem(performanceKey)) > Date.now()) return 'lite'; } catch { /* Device hints still work without storage. */ }
  return 'balanced';
}

function readChoice(): MotionMode | null {
  try {
    const choice = localStorage.getItem(storageKey);
    return choice === 'full' || choice === 'reduced' ? choice : null;
  } catch { return null; }
}

export function MotionPreference({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState(readChoice);
  const [systemReduced, setSystemReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [performance, setPerformance] = useState(initialPerformance);
  const [backgroundVideo, setBackgroundVideo] = useState(true);
  const userRequestedVideo = useRef(false);
  const reduced = choice ? choice === 'reduced' : systemReduced;

  const easeWorkload = useCallback(() => {
    setPerformance('lite');
    try { sessionStorage.setItem(performanceKey, String(Date.now() + 15 * 60 * 1000)); } catch { /* The current page still adapts. */ }
  }, []);
  const suspendBackgroundVideo = useCallback(() => {
    if (!userRequestedVideo.current) setBackgroundVideo(false);
  }, []);
  const resumeBackgroundVideo = useCallback(() => {
    userRequestedVideo.current = true;
    setBackgroundVideo(true);
  }, []);

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReduced(preference.matches);
    const syncChoice = (event: StorageEvent) => {
      if (event.key === storageKey) setChoice(readChoice());
    };
    preference.addEventListener('change', update);
    window.addEventListener('storage', syncChoice);
    return () => {
      preference.removeEventListener('change', update);
      window.removeEventListener('storage', syncChoice);
    };
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
  }, [reduced]);

  useLayoutEffect(() => { document.documentElement.dataset.performance = performance; }, [performance]);

  useEffect(() => {
    if (reduced || performance === 'lite') return;
    let frame = 0;
    let timer = 0;
    let started = 0;
    let last = 0;
    let completed = false;
    const samples: number[] = [];
    const tick = (now: number) => {
      if (!started) started = now;
      // Visibility changes reset the sample; foreground stalls must still count.
      if (last) samples.push(now - last);
      last = now;
      if (now - started < 4000) { frame = requestAnimationFrame(tick); return; }
      completed = true;
      if (samples.length < 40) { easeWorkload(); return; }
      const sorted = [...samples].sort((a, b) => a - b);
      const budget = Math.max(8, Math.min(1000 / 60, sorted[Math.floor(sorted.length * .2)]));
      const slowFrames = samples.filter((duration) => duration > budget * 1.8);
      const sampledTime = samples.reduce((total, duration) => total + duration, 0);
      const blockedTime = slowFrames.reduce((total, duration) => total + duration - budget, 0);
      // Long freezes consume time even when normal frames outnumber them.
      if (slowFrames.length / samples.length > .12 || blockedTime / sampledTime > .25) easeWorkload();
    };
    const schedule = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      if (document.hidden || completed) return;
      started = 0; last = 0; samples.length = 0;
      // A bounded startup sample, rather than a permanent frame-monitoring loop.
      timer = window.setTimeout(() => { frame = requestAnimationFrame(tick); }, 1500);
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => { clearTimeout(timer); cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', schedule); };
  }, [performance, reduced, easeWorkload]);

  function toggle() {
    const next = reduced ? 'full' : 'reduced';
    setChoice(next);
    try { localStorage.setItem(storageKey, next); } catch { /* The choice still applies for this visit. */ }
  }

  return <MotionContext value={{ reduced, toggle, performance, backgroundVideo, resumeBackgroundVideo, easeWorkload, suspendBackgroundVideo }}>{children}</MotionContext>;
}

export function useMotionPreference() { return useContext(MotionContext); }

// Decoding pressure is different from network buffering. Count only actual
// presented/dropped frames while a visible video is playing and has data.
export function useBackgroundVideoBudget(video: RefObject<HTMLVideoElement | null>, active: boolean) {
  const { easeWorkload, suspendBackgroundVideo } = useMotionPreference();
  useEffect(() => {
    const element = video.current;
    if (!active || !element || typeof element.getVideoPlaybackQuality !== 'function') return;
    let previous = element.getVideoPlaybackQuality();
    let slowWindows = 0;
    let severeWindows = 0;
    const timer = window.setInterval(() => {
      const current = element.getVideoPlaybackQuality();
      const frames = current.totalVideoFrames - previous.totalVideoFrames;
      const dropped = current.droppedVideoFrames - previous.droppedVideoFrames;
      previous = current;
      if (document.hidden || element.paused || element.seeking || element.readyState < 3 || frames < 24) { slowWindows = 0; severeWindows = 0; return; }
      const ratio = dropped / frames;
      slowWindows = ratio > .12 ? slowWindows + 1 : 0;
      severeWindows = ratio > .25 ? severeWindows + 1 : 0;
      if (slowWindows === 2) easeWorkload();
      if (severeWindows >= 3) suspendBackgroundVideo();
    }, 2000);
    return () => clearInterval(timer);
  }, [active, video, easeWorkload, suspendBackgroundVideo]);
}
