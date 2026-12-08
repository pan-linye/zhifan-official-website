import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
type PerformanceTier = 'balanced' | 'lite';
const performanceKey = 'website-performance-lite-until';
const MotionContext = createContext({ reduced: false, performance: 'balanced' as PerformanceTier, backgroundVideo: true, resumeBackgroundVideo: () => {}, easeWorkload: () => {} });

function initialPerformance(): PerformanceTier {
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  const lowCapacity = (device.hardwareConcurrency > 0 && device.hardwareConcurrency <= 4) || (device.deviceMemory !== undefined && device.deviceMemory <= 4);
  if (lowCapacity || device.connection?.saveData || /^(slow-)?2g$/.test(device.connection?.effectiveType || '')) return 'lite';
  try { if (Number(sessionStorage.getItem(performanceKey)) > Date.now()) return 'lite'; } catch { /* Device hints still work without storage. */ }
  return 'balanced';
}

export function MotionPreference({ children }: { children: ReactNode }) {
  const [performance, setPerformance] = useState(initialPerformance);
  // The site requires motion to stay enabled. Performance adaptation only
  // reduces rendering work; legacy saved preferences cannot stop the page.
  const reduced = false;
  const backgroundVideo = true;

  const easeWorkload = useCallback(() => {
    setPerformance('lite');
    try { sessionStorage.setItem(performanceKey, String(Date.now() + 15 * 60 * 1000)); } catch { /* The current page still adapts. */ }
  }, []);
  // Preserve the recovery callback used by individual video controllers.
  const resumeBackgroundVideo = useCallback(() => {}, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.motion = 'full';
  }, []);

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
      // A steady 30 Hz browser is a valid baseline; lower tiers need relative stalls or decoding pressure.
      const budget = Math.max(8, Math.min(1000 / 30, sorted[Math.floor(sorted.length * .2)]));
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

  return <MotionContext value={{ reduced, performance, backgroundVideo, resumeBackgroundVideo, easeWorkload }}>{children}</MotionContext>;
}

export function useMotionPreference() { return useContext(MotionContext); }

// Decoding pressure is different from network buffering. Count only actual
// presented/dropped frames while a visible video is playing and has data.
export function useBackgroundVideoBudget(video: RefObject<HTMLVideoElement | null>, active: boolean) {
  const { easeWorkload } = useMotionPreference();
  useEffect(() => {
    const element = video.current;
    if (!active || !element || typeof element.getVideoPlaybackQuality !== 'function') return;
    let previous = element.getVideoPlaybackQuality();
    let slowWindows = 0;
    const timer = window.setInterval(() => {
      const current = element.getVideoPlaybackQuality();
      const frames = current.totalVideoFrames - previous.totalVideoFrames;
      const dropped = current.droppedVideoFrames - previous.droppedVideoFrames;
      previous = current;
      if (document.hidden || element.paused || element.seeking || element.readyState < 3 || frames < 24) { slowWindows = 0; return; }
      const ratio = dropped / frames;
      slowWindows = ratio > .12 ? slowWindows + 1 : 0;
      if (slowWindows === 2) easeWorkload();
    }, 2000);
    return () => clearInterval(timer);
  }, [active, video, easeWorkload]);
}
