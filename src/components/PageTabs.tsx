import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useMotionPreference } from './MotionPreference';
import './PageTabs.css';

type TabPosition = { x: number; y: number; width: number; viewportWidth: number };
type PageTabsProps = { label: string; className?: string; activeKey: string; children: ReactNode };

// Keep the original links/buttons and their semantics; only the shared indicator moves.
export function PageTabs({ label, className = '', activeKey, children }: PageTabsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const positionRef = useRef<TabPosition | null>(null);
  const { reduced } = useMotionPreference();

  function position(animate: boolean, reveal: boolean, force = false) {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;
    const active = container.querySelector<HTMLElement>(":scope > [aria-current='page'], :scope > [aria-pressed='true'], :scope > [aria-selected='true'], :scope > .is-active");
    indicator.dataset.visible = active ? 'true' : 'false';
    if (!active) { positionRef.current = null; return; }

    // Content coordinates stay correct while the container scrolls horizontally.
    const next = { x: active.offsetLeft, y: active.offsetTop + active.offsetHeight - 11, width: active.offsetWidth, viewportWidth: container.clientWidth };
    const previous = positionRef.current;
    const ready = indicator.dataset.ready === 'true';
    const changed = force || !previous || previous.x !== next.x || previous.y !== next.y || previous.width !== next.width || previous.viewportWidth !== next.viewportWidth;
    if (changed) {
      const immediate = !animate || !ready || reduced;
      if (immediate) indicator.dataset.ready = 'false';
      indicator.style.setProperty('--page-tab-x', `${next.x}px`);
      indicator.style.setProperty('--page-tab-y', `${next.y}px`);
      indicator.style.setProperty('--page-tab-width', String(next.width));
      positionRef.current = next;
      if (immediate) {
        // Flush only for initial/resize/restored layout, never on animation frames.
        indicator.getBoundingClientRect();
        indicator.dataset.ready = 'true';
      }
    }

    if (!reveal && !(changed && !animate)) return;
    const left = container.scrollLeft;
    const viewport = next.viewportWidth;
    let target = left;
    if (next.width > viewport - 24 || next.x < left + 12) target = next.x - 12;
    else if (next.x + next.width > left + viewport - 12) target = next.x + next.width - viewport + 12;
    target = Math.max(0, Math.min(target, container.scrollWidth - viewport));
    // Cancel an earlier reveal before retargeting, including when the new tab is already visible.
    container.scrollTo({ left, behavior: 'instant' });
    if (target !== left) container.scrollTo({ left: target, behavior: animate && ready && !reduced ? 'smooth' : 'instant' });
  }

  useLayoutEffect(() => { position(!reduced, true); }, [activeKey, children, reduced]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { frame = 0; position(false, false); });
    };
    const pageHide = () => { cancelAnimationFrame(frame); frame = 0; };
    const pageShow = () => { pageHide(); position(false, true, true); };
    const resize = new ResizeObserver(measure);
    resize.observe(container);
    container.querySelectorAll<HTMLElement>(':scope > a, :scope > button').forEach((tab) => resize.observe(tab));
    window.addEventListener('pageshow', pageShow);
    window.addEventListener('pagehide', pageHide);
    return () => {
      pageHide();
      resize.disconnect();
      window.removeEventListener('pageshow', pageShow);
      window.removeEventListener('pagehide', pageHide);
    };
  }, [children, reduced]);

  return <nav className={`page-tabs page-tabs--sliding${className ? ` ${className}` : ''}`} aria-label={label}>
    <div className="container" ref={containerRef}>
      <span ref={indicatorRef} className="page-tabs__indicator" aria-hidden="true" />
      {children}
    </div>
  </nav>;
}
