type SmoothScrollOptions = {
  immediate?: boolean;
  duration?: number;
  extraOffset?: number;
  lockId?: string;
  highlight?: boolean;
  onComplete?: () => void;
};

let activeRaf = 0;
let activeCleanup: (() => void) | null = null;
let programmaticUntil = 0;
let lockedAnchorId: string | null = null;
let manualUnlockBound = false;
const highlightTimers = new WeakMap<HTMLElement, number>();

export function isReducedMotion(): boolean {
  const mode = document.documentElement.dataset.motion;
  if (mode === 'reduced') return true;
  if (mode === 'full') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function ensureManualUnlockListeners() {
  if (manualUnlockBound || typeof window === 'undefined') return;
  manualUnlockBound = true;
  const clearLock = () => {
    if (!isProgrammaticScrolling()) {
      lockedAnchorId = null;
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
      lockedAnchorId = null;
    }
  };
  window.addEventListener('wheel', clearLock, { passive: true });
  window.addEventListener('touchmove', clearLock, { passive: true });
  window.addEventListener('keydown', onKeyDown, { passive: true });
}

export function isProgrammaticScrolling(): boolean {
  return activeRaf !== 0 || performance.now() < programmaticUntil;
}

export function getLockedAnchorId(): string | null {
  return lockedAnchorId;
}

export function clearAnchorLock() {
  lockedAnchorId = null;
}

export function cancelSmoothScroll() {
  if (activeRaf) {
    cancelAnimationFrame(activeRaf);
    activeRaf = 0;
  }
  if (activeCleanup) {
    const cleanup = activeCleanup;
    activeCleanup = null;
    cleanup();
  }
  programmaticUntil = 0;
}

/**
 * Compute exact sticky top offset (fixed site header + any sticky in-page tab bar that precedes target).
 */
export function getStickyOffsetForElement(target?: Element | null, extraOffset?: number): number {
  const headerHeight = document.querySelector('header.chrome-header')?.getBoundingClientRect().height
    ?? document.querySelector('header')?.getBoundingClientRect().height
    ?? 0;

  let stickyTabsHeight = 0;
  if (target) {
    const stickyBars = Array.from(document.querySelectorAll<HTMLElement>('[data-sticky-tabs], .company-tabs--sticky'));
    for (const bar of stickyBars) {
      if (bar.contains(target)) continue;
      const rect = bar.getBoundingClientRect();
      if (rect.height <= 0 || getComputedStyle(bar).display === 'none') continue;
      const precedes = (bar.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      if (precedes) {
        stickyTabsHeight = Math.max(stickyTabsHeight, rect.height);
      }
    }
  }

  const isFlushBand = Boolean(
    target instanceof HTMLElement
    && (target.hasAttribute('data-company-section') || target.hasAttribute('data-flush-anchor') || target.id === 'home-business'),
  );
  const breathing = extraOffset ?? (isFlushBand ? 0 : 22);
  return Math.ceil(headerHeight + stickyTabsHeight + breathing);
}

function easeOutQuintDamped(t: number): number {
  // Smooth damped deceleration curve with gentle arrival
  return 1 - Math.pow(1 - t, 4.15);
}

function pulseTargetHighlight(target: HTMLElement) {
  const prev = highlightTimers.get(target);
  if (prev) window.clearTimeout(prev);
  delete target.dataset.anchorArrived;
  // Force reflow only if re-triggering on the same element
  void target.offsetWidth;
  target.dataset.anchorArrived = 'true';
  const timer = window.setTimeout(() => {
    delete target.dataset.anchorArrived;
    highlightTimers.delete(target);
  }, 1100);
  highlightTimers.set(target, timer);
}

export function animateScrollTo(targetY: number, options: SmoothScrollOptions = {}) {
  ensureManualUnlockListeners();
  cancelSmoothScroll();

  if (options.lockId !== undefined) {
    lockedAnchorId = options.lockId || null;
  }

  const scroller = document.scrollingElement || document.documentElement;
  const maxScroll = () => Math.max(0, scroller.scrollHeight - window.innerHeight);
  const destination = Math.max(0, Math.min(targetY, maxScroll()));
  const startY = window.scrollY;
  const distance = Math.abs(destination - startY);

  if (options.immediate || isReducedMotion() || distance < 2) {
    programmaticUntil = performance.now() + 90;
    window.scrollTo({ left: window.scrollX, top: destination, behavior: 'instant' });
    options.onComplete?.();
    window.dispatchEvent(new CustomEvent('zhifan:scrollend', { detail: { lockId: lockedAnchorId } }));
    return;
  }

  const duration = options.duration ?? Math.round(Math.min(780, Math.max(430, 340 + Math.sqrt(distance) * 9.8)));
  const startTime = performance.now();
  const abortController = new AbortController();

  const abortOnUserInput = (event: Event) => {
    if (event.type === 'keydown') {
      const key = (event as KeyboardEvent).key;
      if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape'].includes(key)) return;
    }
    lockedAnchorId = null;
    cancelSmoothScroll();
  };

  const { signal } = abortController;
  window.addEventListener('wheel', abortOnUserInput, { passive: true, signal });
  window.addEventListener('touchstart', abortOnUserInput, { passive: true, signal });
  window.addEventListener('keydown', abortOnUserInput, { passive: true, signal });

  activeCleanup = () => {
    abortController.abort();
  };

  const step = (now: number) => {
    const elapsed = Math.max(0, now - startTime);
    const progress = Math.min(1, elapsed / duration);
    const eased = easeOutQuintDamped(progress);
    const liveDest = Math.max(0, Math.min(targetY, maxScroll()));
    const nextY = startY + (liveDest - startY) * eased;

    programmaticUntil = now + 140;
    window.scrollTo({ left: window.scrollX, top: nextY, behavior: 'instant' });

    if (progress < 1) {
      activeRaf = requestAnimationFrame(step);
      return;
    }

    activeRaf = 0;
    if (activeCleanup) {
      const cleanup = activeCleanup;
      activeCleanup = null;
      cleanup();
    }
    programmaticUntil = performance.now() + 140;
    window.scrollTo({ left: window.scrollX, top: liveDest, behavior: 'instant' });
    options.onComplete?.();
    window.dispatchEvent(new CustomEvent('zhifan:scrollend', { detail: { lockId: lockedAnchorId } }));
  };

  programmaticUntil = startTime + duration + 140;
  activeRaf = requestAnimationFrame(step);
}

export function smoothScrollToTop(options: Omit<SmoothScrollOptions, 'extraOffset'> = {}) {
  clearAnchorLock();
  animateScrollTo(0, options);
}

export function smoothScrollToElement(target: HTMLElement, options: SmoothScrollOptions = {}) {
  const offset = getStickyOffsetForElement(target, options.extraOffset);
  const rawTop = target.getBoundingClientRect().top + window.scrollY - offset;
  if (options.highlight !== false && !target.hasAttribute('data-company-section') && target.id !== 'home-business') {
    pulseTargetHighlight(target);
  }
  animateScrollTo(Math.max(0, rawTop), options);
}

/**
 * Scroll to an element by ID, waiting briefly via MutationObserver if a lazy route is still mounting.
 */
export function smoothScrollToHashId(
  id: string,
  options: SmoothScrollOptions & { waitTimeoutMs?: number } = {},
): () => void {
  if (!id) return () => {};
  const existing = document.getElementById(id);
  if (existing) {
    smoothScrollToElement(existing, options);
    return () => {};
  }

  let settled = false;
  const root = document.querySelector('main') || document.body;
  const abortController = new AbortController();

  const stop = () => {
    if (settled) return;
    settled = true;
    observer.disconnect();
    window.clearTimeout(timeout);
    abortController.abort();
  };

  const observer = new MutationObserver(() => {
    const mounted = document.getElementById(id);
    if (!mounted) return;
    stop();
    // Wait one frame for layout & sticky tab measurements to settle
    requestAnimationFrame(() => {
      if (document.getElementById(id) === mounted) {
        smoothScrollToElement(mounted, options);
      }
    });
  });

  observer.observe(root, { childList: true, subtree: true });
  const timeout = window.setTimeout(stop, options.waitTimeoutMs ?? 2400);

  for (const evt of ['wheel', 'touchstart', 'keydown'] as const) {
    window.addEventListener(evt, stop, { once: true, passive: true, signal: abortController.signal });
  }

  return stop;
}
