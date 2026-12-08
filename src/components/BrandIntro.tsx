import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { media } from '../data/media';
import { useMotionPreference } from './MotionPreference';
import './brand-intro.css';

const playedKey = 'zhifan-brand-intro-played';
let playedInDocument = false;
const signatureStrokes = [
  'M21 320 C31 320 44 317 55 317 C47 328 32 340 20 351 C35 347 53 357 67 345',
  'M109 370 C119 380 122 355 125 331 C127 310 132 286 143 289 C154 293 142 315 125 321 M119 328 C134 325 150 321 163 316',
  'M162 317 C157 335 156 354 173 343 C185 333 191 316 195 312 C192 327 189 348 204 343 C216 338 224 322 231 315',
  'M231 316 C226 331 222 342 218 351 C231 338 245 319 252 323 C256 329 251 343 266 347 C275 350 281 345 286 342',
];

function isIntroPreview() {
  return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname)
    && new URLSearchParams(window.location.search).get('intro') === '1';
}

function shouldPlay() {
  if (isIntroPreview()) return true;
  if (playedInDocument || window.location.hash || window.scrollY > 8) return false;
  try { return sessionStorage.getItem(playedKey) !== '1'; } catch { return true; }
}

/** A visit-level brand entrance; the page and its media mount underneath immediately. */
export function BrandIntro() {
  const { reduced, performance: tier } = useMotionPreference();
  const [visible, setVisible] = useState(shouldPlay);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const preview = useRef(isIntroPreview()).current;
  const overlay = useRef<HTMLDivElement>(null);
  const stop = useRef(() => {});
  const id = `brand-intro-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;

  useEffect(() => {
    const updateVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  useLayoutEffect(() => {
    // A background tab waits for the visitor instead of silently consuming its entrance.
    if (!visible || !pageVisible || !overlay.current) return;
    playedInDocument = true;
    try { sessionStorage.setItem(playedKey, '1'); } catch { /* Memory still prevents a replay during navigation. */ }

    const element = overlay.current;
    const root = document.documentElement;
    const animations: Animation[] = [];
    const timers: number[] = [];
    let observer: ResizeObserver | undefined;
    let workload: PerformanceObserver | undefined;
    let done = false;
    const clear = () => {
      timers.forEach(clearTimeout);
      animations.forEach((animation) => animation.cancel());
      observer?.disconnect();
      workload?.disconnect();
      delete root.dataset.brandIntro;
    };
    const finish = () => {
      if (done) return;
      done = true;
      clear();
      element.style.display = 'none';
      setVisible(false);
    };
    stop.current = finish;
    const animate = (target: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      const animation = target.animate(frames, { fill: 'both', ...options });
      animations.push(animation);
      return animation;
    };
    const onKey = (event: KeyboardEvent) => {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) finish();
    };
    const onVisibility = () => { if (document.hidden) finish(); };
    window.addEventListener('wheel', finish, { passive: true });
    window.addEventListener('touchstart', finish, { passive: true });
    window.addEventListener('scroll', finish, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', finish);
    window.addEventListener('locationchange', finish);
    window.addEventListener('pagehide', finish);
    document.addEventListener('visibilitychange', onVisibility);

    const surface = element.querySelector<HTMLElement>('.brand-intro__surface')!;
    if ((reduced && !preview) || typeof element.animate !== 'function') {
      finish();
    } else {
      root.dataset.brandIntro = 'full';
      const startedAt = window.performance.now();
      let busyStartup = false;
      const checkWorkload = (entries: PerformanceEntry[]) => {
        if (entries.some((entry) => entry.duration > 80 && entry.startTime + entry.duration > startedAt - 500)) busyStartup = true;
      };
      // Observe startup only; avoid running a permanent per-frame performance loop.
      if (!preview && tier !== 'lite') {
        try {
          workload = new PerformanceObserver((list) => checkWorkload(list.getEntries()));
          workload.observe({ type: 'longtask', buffered: true });
        } catch { /* Device hints and the bounded decode wait still provide a fallback. */ }
      }
      // A missing logo or slow connection must never hold the page behind an entrance.
      const loadDeadline = window.setTimeout(finish, 350);
      timers.push(loadDeadline, window.setTimeout(finish, 2350));
      const prepare = async () => {
        await Promise.all([media.logoDark, media.logoLight].map(async (source) => {
          const image = new Image();
          image.src = source;
          await image.decode();
        }));
        if (done) return;
        clearTimeout(loadDeadline);
        if (workload) checkWorkload(workload.takeRecords());
        workload?.disconnect();
        const lite = !preview && (tier === 'lite' || busyStartup || window.performance.now() - startedAt > 160);
        root.dataset.brandIntro = lite ? 'lite' : 'full';
        element.dataset.mode = lite ? 'lite' : 'full';
        const target = document.querySelector<HTMLElement>('.chrome-header .chrome-brand__symbol');
        const signature = element.querySelector<HTMLElement>('.brand-intro__signature')!;
        const sail = element.querySelector<HTMLElement>('.brand-intro__sail')!;
        if (!target) { finish(); return; }
        const bounds = target.getBoundingClientRect();
        if (!bounds.width || !bounds.height) { finish(); return; }
        [signature, sail].forEach((layer) => Object.assign(layer.style, {
          left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px`,
        }));
        observer = new ResizeObserver(() => {
          const next = target.getBoundingClientRect();
          if (Math.abs(next.width - bounds.width) > .5 || Math.abs(next.height - bounds.height) > .5 || Math.abs(next.left - bounds.left) > .5 || Math.abs(next.top - bounds.top) > .5) finish();
        });
        observer.observe(target);
        const unit = Math.min(bounds.width / 300, bounds.height / 379);
        const scale = Math.min(260, window.innerWidth * .6) / bounds.width;
        const x = window.innerWidth / 2 - bounds.left - bounds.width / 2 * scale;
        const y = window.innerHeight * .47 - bounds.top - ((bounds.height - 379 * unit) / 2 + 329 * unit) * scale;
        const start = `translate3d(${x}px,${y}px,0) scale(${scale})`;
        signature.style.transform = start;
        signature.style.visibility = 'visible';
        element.dataset.phase = lite ? 'appearing' : 'writing';
        let delay = 100;
        const weights = [.22, .34, .23, .21];
        if (!lite) element.querySelectorAll<SVGPathElement>('.brand-intro__stroke').forEach((path, index) => {
          const length = path.getTotalLength();
          path.style.strokeDasharray = String(length);
          path.style.strokeDashoffset = String(length);
          animate(path, [{ strokeDashoffset: length }, { strokeDashoffset: 0 }], {
            delay, duration: 820 * weights[index], easing: 'cubic-bezier(.32,.12,.64,.92)',
          });
          delay += 820 * weights[index];
        });
        const complete = element.querySelector<SVGGElement>('.brand-intro__complete')!;
        if (lite) {
          // Keep the recognisable signature and arrival; omit SVG stroke painting on slower devices.
          complete.style.opacity = '1';
          animate(signature, [{ opacity: 0 }, { opacity: 1 }], { delay: 40, duration: 180 });
        } else {
          animate(complete, [{ opacity: 0 }, { opacity: 1 }], { delay: delay - 40, duration: 70 });
        }
        const departure = lite ? 380 : delay + 90;
        const arrival = departure + 650;
        const ease = 'cubic-bezier(.22,1,.36,1)';
        animate(signature, [{ transform: start }, { transform: 'translate3d(0,0,0) scale(1)' }], {
          delay: departure, duration: 650, easing: 'cubic-bezier(.65,0,.2,1)',
        });
        animate(surface, [{ opacity: 1 }, { opacity: 0 }], { delay: departure + 143, duration: 507, easing: ease });
        // The sail has its own stationary layer; only its opacity changes.
        animate(sail, [{ opacity: 0 }, { opacity: 1 }], { delay: arrival - 500, duration: 750, easing: 'cubic-bezier(.4,0,.2,1)' });
        const lightHeader = Boolean(target.closest('.chrome-brand--light'));
        if (lightHeader) element.querySelectorAll('.brand-intro__light').forEach((layer) => {
          animate(layer, [{ opacity: 0 }, { opacity: 1 }], { delay: departure + 160, duration: 330, easing: ease });
        });
        document.querySelectorAll('.chrome-header .chrome-brand__wordmark, .chrome-header__inner > :not(.chrome-brand)').forEach((item) => {
          animate(item, [{ opacity: 0 }, { opacity: 1 }], { delay: departure + 355, duration: 370, easing: ease });
        });
        timers.push(window.setTimeout(() => { if (!done) element.dataset.phase = 'arrived'; }, arrival));
        timers.push(window.setTimeout(finish, arrival + 250));
      };
      void prepare().catch(finish);
    }

    return () => {
      done = true;
      clear();
      stop.current = () => {};
      window.removeEventListener('wheel', finish);
      window.removeEventListener('touchstart', finish);
      window.removeEventListener('scroll', finish);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', finish);
      window.removeEventListener('locationchange', finish);
      window.removeEventListener('pagehide', finish);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [visible, pageVisible, preview, reduced, tier]);

  if (!visible) return null;
  return <div ref={overlay} className="brand-intro" aria-hidden="true" onClick={() => stop.current()}>
    <div className="brand-intro__surface" />
    <div className="brand-intro__signature">
      <svg viewBox="0 0 300 379">
        <defs>
          <image id={`${id}-color`} href={media.logoDark} width="300" height="379" />
          <image id={`${id}-light`} href={media.logoLight} width="300" height="379" />
          <clipPath id={`${id}-signature`}><rect x="0" y="278" width="300" height="101" /></clipPath>
          <clipPath id={`${id}-sail`}><rect x="0" y="0" width="300" height="265" /></clipPath>
          <mask id={`${id}-writing`} maskUnits="userSpaceOnUse" x="0" y="278" width="300" height="101">
            {signatureStrokes.map((d) => <path key={d} className="brand-intro__stroke" d={d} />)}
          </mask>
        </defs>
        <g clipPath={`url(#${id}-signature)`}>
          <g mask={`url(#${id}-writing)`}>
            <use href={`#${id}-color`} /><use className="brand-intro__light" href={`#${id}-light`} />
          </g>
          <g className="brand-intro__complete">
            <use href={`#${id}-color`} /><use className="brand-intro__light" href={`#${id}-light`} />
          </g>
        </g>
      </svg>
    </div>
    <div className="brand-intro__sail">
      <svg viewBox="0 0 300 379"><g clipPath={`url(#${id}-sail)`}>
        <use href={`#${id}-color`} /><use className="brand-intro__light" href={`#${id}-light`} />
      </g></svg>
    </div>
  </div>;
}
