import { useEffect } from 'react';
import { useMotionPreference } from './MotionPreference';

function isCoarseWheel(event: WheelEvent) {
  if (event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return true;
  // Precision trackpads already supply their own small steps and momentum.
  // Windows/Chrome mouse wheels normally report quantised 40/100/120px steps.
  const amount = Math.abs(event.deltaY);
  return amount >= 40 && [40, 100, 120].some((step) => amount % step === 0);
}

function ownsNestedScroll(event: WheelEvent) {
  for (const node of event.composedPath()) {
    if (!(node instanceof HTMLElement) || node === document.body || node === document.documentElement) continue;
    if (node.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"], dialog')) return true;
    if (node.scrollHeight <= node.clientHeight + 1) continue;
    const style = getComputedStyle(node);
    if (!/(auto|scroll|overlay)/.test(style.overflowY)) continue;
    const canConsume = event.deltaY > 0
      ? node.scrollTop + node.clientHeight < node.scrollHeight - 1
      : node.scrollTop > 1;
    if (canConsume || /contain|none/.test(style.overscrollBehaviorY)) return true;
  }
  return false;
}

/** Smooth only stepped desktop wheels; touch and precision devices stay native. */
export function SmoothScroll() {
  const { reduced } = useMotionPreference();

  useEffect(() => {
    if (reduced) return;
    const desktopPointer = matchMedia('(hover: hover) and (pointer: fine)');
    const systemReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previousTime = 0;
    let target = window.scrollY;
    let expected = window.scrollY;
    let direction = 0;
    let precisionUntil = 0;

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
      direction = 0;
      target = expected = window.scrollY;
    };
    const limit = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const tick = (now: number) => {
      frame = 0;
      // A route, scrollbar drag, focus change or another native scroll owns the
      // viewport as soon as it moves it; never tug it back towards an old goal.
      if (Math.abs(window.scrollY - expected) > 2) { stop(); return; }
      target = Math.max(0, Math.min(target, limit()));
      const delta = target - window.scrollY;
      const elapsed = previousTime ? Math.min(64, now - previousTime) : 1000 / 60;
      previousTime = now;
      // Browsers round scroll positions. A sub-pixel final step can otherwise
      // leave a 1–2px gap and schedule frames forever without moving.
      const step = Math.min(Math.abs(delta), Math.max(1, Math.abs(delta) * (1 - Math.exp(-elapsed / 68))));
      const next = window.scrollY + Math.sign(delta) * step;
      window.scrollTo({ top: next, behavior: 'instant' });
      expected = window.scrollY;
      if (Math.abs(target - expected) > .65) frame = requestAnimationFrame(tick);
      else stop();
    };
    const wheel = (event: WheelEvent) => {
      if (!desktopPointer.matches || systemReducedMotion.matches || event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
        || Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.deltaY || document.hidden
        || (window.visualViewport?.scale ?? 1) !== 1 || ownsNestedScroll(event)) { stop(); return; }
      const now = performance.now();
      if (!isCoarseWheel(event)) { precisionUntil = now + 500; stop(); return; }
      if (now < precisionUntil) { stop(); return; }
      const bodyStyle = getComputedStyle(document.body);
      if (bodyStyle.overflowY === 'hidden' || bodyStyle.overflowY === 'clip') { stop(); return; }
      const scrollLimit = limit();
      if (!scrollLimit) return;
      const nextDirection = Math.sign(event.deltaY);
      const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 18 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight * .85 : 1);
      // Reverse immediately, without waiting for the previous direction's tail.
      if (!frame || nextDirection !== direction) target = window.scrollY;
      const maxLead = Math.max(320, window.innerHeight * .8);
      target = Math.max(0, Math.min(scrollLimit, Math.max(window.scrollY - maxLead, Math.min(window.scrollY + maxLead, target + delta))));
      if (target === window.scrollY) { stop(); return; }
      event.preventDefault();
      direction = nextDirection;
      if (!frame) {
        previousTime = 0;
        // Cancel any in-progress native anchor animation at its current point.
        window.scrollTo({ top: window.scrollY, behavior: 'instant' });
        expected = window.scrollY;
        frame = requestAnimationFrame(tick);
      }
    };

    window.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('pointerdown', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('keydown', stop);
    window.addEventListener('locationchange', stop);
    window.addEventListener('popstate', stop);
    window.addEventListener('hashchange', stop);
    window.addEventListener('resize', stop);
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', stop);
    systemReducedMotion.addEventListener('change', stop);
    return () => {
      stop();
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('pointerdown', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', stop);
      window.removeEventListener('locationchange', stop);
      window.removeEventListener('popstate', stop);
      window.removeEventListener('hashchange', stop);
      window.removeEventListener('resize', stop);
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', stop);
      systemReducedMotion.removeEventListener('change', stop);
    };
  }, [reduced]);

  return null;
}
