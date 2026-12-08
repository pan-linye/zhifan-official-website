import { HomePage } from './pages/HomePage';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ServicePage, CasePage } from './pages/WorkPage';
import { PlatformShowcase } from './features/platforms/PlatformShowcase';
import { BusinessOverview } from './features/business/BusinessOverview';
import { PageHero } from './components/PageHero';
import { media } from './data/media';
import { CompanyPage, ContactPage } from './features/company';
import { Header, Footer, ContactWidget } from './components/SiteChrome';
import { useMotionPreference } from './components/MotionPreference';
import { BrandIntro } from './components/BrandIntro';
import { businessPageHref, caseIdByPath, caseStudies, company, serviceAliases, services } from './data/site';

type SiteLocation = { pathname: string; search: string; hash: string; href: string };
type NavigationKind = 'push' | 'pop' | 'hash';
type ScrollPosition = { x: number; y: number };
type NavigationEntry = { id: string };
const navigationStateKey = '__zhifanNavigation';
const companyPaths = new Set(['/about.html', '/history.html', '/development.html', '/honor.html', '/news.html', '/hzhb.html']);
const contactPaths = new Set(['/contact.html', '/message.html', '/rczp.html']);

function readLocation(): SiteLocation {
  const { pathname, search, hash } = window.location;
  return { pathname, search, hash, href: `${pathname}${search}${hash}` };
}

function pageGroup(path: string) {
  if (companyPaths.has(path) || path.startsWith('/news_dt/')) return 'company';
  if (contactPaths.has(path)) return 'contact';
  return null;
}

function isSitePage(path: string) {
  return path === '/' || path === '/home.html' || path === businessPageHref || path === '/platforms.html' || path === '/products_1/2.html'
    || Boolean(pageGroup(path) || caseIdByPath[path] || serviceAliases[path])
    || services.some((item) => item.href === path)
    || path.startsWith('/products_dt/') || path.startsWith('/pro_d/');
}

export function App() {
  const { reduced } = useMotionPreference();
  const [location, setLocation] = useState(readLocation);
  const currentLocation = useRef(location);
  const initialHashHandled = useRef(false);
  const pendingNavigation = useRef<{ href: string; scroll: ScrollPosition; focus: Element | null; kind: NavigationKind; sameGroup: boolean; samePage: boolean; revealHash: boolean } | null>(null);
  const positions = useRef(new Map<string, ScrollPosition>());
  const path = location.pathname;
  const isHome = path === '/' || path === '/home.html';
  const legacyCaseId = path.startsWith('/products_dt/') || path.startsWith('/pro_d/') ? path.split('/').pop()?.replace('.html', '') : undefined;
  const caseId = caseIdByPath[path] || caseStudies.find((item) => item.id === legacyCaseId)?.id;
  useEffect(() => {
    let sequence = 0;
    const originalPushState = window.history.pushState;
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const scroll = (): ScrollPosition => ({ x: window.scrollX, y: window.scrollY });
    const entry = (): NavigationEntry => {
      const state = window.history.state;
      const saved = state?.[navigationStateKey];
      if (saved && typeof saved.id === 'string') return saved;
      const next = { id: `${Date.now().toString(36)}-${++sequence}` };
      window.history.replaceState({ ...(state || {}), [navigationStateKey]: next }, '', window.location.href);
      return next;
    };
    let activeEntry = entry();
    positions.current.set(activeEntry.id, scroll());
    const initialLocation = readLocation();
    const initialHashEvents = new AbortController();
    let initialHashFrame = 0;
    const cancelInitialHash = () => {
      cancelAnimationFrame(initialHashFrame);
      initialHashEvents.abort();
    };
    const settleInitialHash = () => {
      initialHashFrame = requestAnimationFrame(() => {
        if (readLocation().href === initialLocation.href) {
          let id = '';
          try { id = decodeURIComponent(initialLocation.hash.slice(1)); } catch { /* Ignore malformed fragment URLs. */ }
          const target = id ? document.getElementById(id) : null;
          const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
          if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - headerHeight, behavior: 'instant' });
        }
        initialHashEvents.abort();
      });
    };
    // Native fragment scrolling can run after React's first layout. Align once
    // after load, unless the visitor has already moved on or started operating.
    if (initialLocation.hash) {
      const signal = initialHashEvents.signal;
      for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown']) window.addEventListener(event, cancelInitialHash, { once: true, capture: true, passive: true, signal });
      if (document.readyState === 'complete') settleInitialHash();
      else window.addEventListener('load', settleInitialHash, { once: true, signal });
    }
    const rememberScroll = () => {
      activeEntry = entry();
      positions.current.set(activeEntry.id, scroll());
    };
    const publish = (next: SiteLocation, kind: NavigationKind, targetScroll: ScrollPosition, revealHash = true) => {
      const previous = currentLocation.current;
      const sameGroup = Boolean(pageGroup(previous.pathname) && pageGroup(previous.pathname) === pageGroup(next.pathname));
      const samePage = previous.pathname === next.pathname;
      pendingNavigation.current = { href: next.href, scroll: targetScroll, focus: document.activeElement, kind, sameGroup, samePage, revealHash };
      currentLocation.current = next;
      window.dispatchEvent(new CustomEvent('locationchange', { detail: { from: previous.href, to: next.href, kind, preserveScroll: sameGroup || samePage } }));
    };
    const syncLocation = () => {
      const next = readLocation();
      currentLocation.current = next;
      setLocation((previous) => previous.href === next.href && !pendingNavigation.current ? previous : next);
    };
    // Existing work/platform controls also push history entries. Give every
    // entry its own scroll identity, even when a control copies the old state,
    // and notify URL consumers without moving an in-page tab's viewport/focus.
    const trackedPushState: History['pushState'] = (data, unused, url) => {
      rememberScroll();
      const nextEntry = { id: `${Date.now().toString(36)}-${++sequence}` };
      originalPushState.call(window.history, { ...(data || {}), [navigationStateKey]: nextEntry }, unused, url);
      activeEntry = nextEntry;
      const targetScroll = scroll();
      positions.current.set(activeEntry.id, targetScroll);
      publish(readLocation(), 'push', targetScroll, false);
    };
    const onPopState = () => {
      const previous = currentLocation.current;
      const next = readLocation();
      positions.current.set(activeEntry.id, scroll());
      activeEntry = entry();
      const savedScroll = positions.current.get(activeEntry.id);
      const unchangedPage = previous.pathname === next.pathname;
      publish(next, 'pop', savedScroll || (unchangedPage ? scroll() : { x: 0, y: 0 }));
    };
    const onHashChange = () => {
      const next = readLocation();
      if (next.href !== currentLocation.current.href) publish(next, 'hash', scroll());
    };
    const onAnchorClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!anchor || anchor.hasAttribute('download') || anchor.relList.contains('external') || (anchor.target && anchor.target !== '_self')) return;
      const url = new URL(anchor.href, window.location.href);
      const previous = readLocation();
      if (url.origin !== window.location.origin) return;
      const sameDocument = url.pathname === previous.pathname && url.search === previous.search;
      let hashTarget: HTMLElement | null = null;
      if (sameDocument && url.hash) {
        try { hashTarget = document.getElementById(decodeURIComponent(url.hash.slice(1))); } catch { return; }
        if (!hashTarget) return;
      }
      const siteNavigation = isSitePage(url.pathname);
      if (!hashTarget && !siteNavigation) return;
      event.preventDefault();
      const next = { pathname: url.pathname, search: url.search, hash: url.hash, href: `${url.pathname}${url.search}${url.hash}` };
      if (next.href === previous.href) {
        if (hashTarget) {
          const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
          window.scrollTo({ top: hashTarget.getBoundingClientRect().top + window.scrollY - headerHeight, behavior: document.documentElement.dataset.motion === 'reduced' ? 'instant' : 'smooth' });
        } else if (url.pathname === businessPageHref) {
          window.scrollTo({ top: 0, behavior: document.documentElement.dataset.motion === 'reduced' ? 'instant' : 'smooth' });
        }
        return;
      }
      rememberScroll();
      const sameGroup = Boolean(pageGroup(previous.pathname) && pageGroup(previous.pathname) === pageGroup(next.pathname));
      let nextScroll = hashTarget || sameGroup ? scroll() : { x: 0, y: 0 };
      // A shorter panel must not push the viewport into the footer. Keep the
      // hero and tabs in place; deep content links return to the visible tabs.
      if (sameGroup && !hashTarget) {
        const tabs = document.querySelector<HTMLElement>('.company-tabs');
        const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
        if (tabs) nextScroll = { x: nextScroll.x, y: Math.min(nextScroll.y, Math.max(0, tabs.getBoundingClientRect().top + window.scrollY - headerHeight)) };
      }
      activeEntry = { id: `${Date.now().toString(36)}-${++sequence}` };
      originalPushState.call(window.history, { ...(window.history.state || {}), [navigationStateKey]: activeEntry }, '', next.href);
      positions.current.set(activeEntry.id, nextScroll);
      publish(next, hashTarget ? 'hash' : 'push', nextScroll);
    };
    window.history.pushState = trackedPushState;
    window.addEventListener('locationchange', syncLocation);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('scroll', rememberScroll, { passive: true });
    document.addEventListener('click', onAnchorClick);
    return () => {
      cancelInitialHash();
      if (window.history.pushState === trackedPushState) window.history.pushState = originalPushState;
      window.history.scrollRestoration = previousRestoration;
      window.removeEventListener('locationchange', syncLocation);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('scroll', rememberScroll);
      document.removeEventListener('click', onAnchorClick);
    };
  }, []);

  useLayoutEffect(() => {
    const pending = pendingNavigation.current;
    if (pending && pending.href !== location.href) return;
    if (!pending && initialHashHandled.current) return;
    initialHashHandled.current = true;
    if (pending) {
      pendingNavigation.current = null;
      window.scrollTo({ left: pending.scroll.x, top: pending.scroll.y, behavior: 'instant' });
      const previousFocus = pending.focus;
      const lostFocus = !previousFocus?.isConnected || Boolean(previousFocus.closest('[hidden], [inert]'));
      const focusTab = pending.sameGroup && (lostFocus || (pending.kind === 'pop' && Boolean(previousFocus?.closest('.company-tabs'))));
      const target = focusTab
        ? document.querySelector<HTMLElement>('.company-tabs a[aria-current="page"]')
        : !pending.sameGroup && !pending.samePage ? document.querySelector<HTMLElement>('main h1') || document.querySelector<HTMLElement>('main') : null;
      if (target) {
        if (!target.matches('a, button, input, textarea, select, [tabindex]')) target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }
    }
    if (!location.hash || pending?.kind === 'pop' || pending?.revealHash === false) return;
    let id: string;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const target = document.getElementById(id);
    if (!target) return;
    const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - headerHeight, behavior: pending?.kind === 'hash' && !reduced ? 'smooth' : 'instant' });
  }, [location, reduced]);
  useEffect(() => {
    // 业务页同时管理子项与旧链接标题，避免父级 effect 覆盖已选子项。
    if (services.some((item) => item.href === path) || serviceAliases[path]) return;
    const pageNames: Record<string, string> = { '/about.html': new URLSearchParams(location.search).get('section') === 'history' ? '发展节点' : '关于我们', '/history.html': '发展节点', '/development.html': '发展节点', '/honor.html': '荣誉资质', '/hzhb.html': '生态合作', '/news.html': '新闻动态', '/contact.html': '联系我们', '/message.html': '项目需求', '/rczp.html': '联系我们', '/products_1/2.html': '代表作品', '/platforms.html': '技术平台' };
    const service = services.find((item) => item.href === path || item.id === serviceAliases[path]?.category);
    const project = caseStudies.find((item) => item.id === caseId);
    const title = isHome ? company.tagline : path === businessPageHref ? '业务板块' : pageNames[path] || service?.title || project?.title || (path.startsWith('/news_dt/') ? '新闻动态' : '页面未找到');
    document.title = `${title} | ${company.shortName}`;
  }, [path, location.search, isHome, caseId]);
  let page;
  if (isHome) page = <HomePage />;
  else if (path === businessPageHref) page = <BusinessOverview />;
  else if (caseId) page = <CasePage id={caseId} />;
  else if (path.startsWith('/products_dt/') || path.startsWith('/pro_d/')) page = <CasePage id={path.split('/').pop()?.replace('.html', '') || ''} />;
  else if (path === '/about.html') page = <CompanyPage section={new URLSearchParams(location.search).get('section') === 'history' ? 'history' : 'about'} />;
  else if (path === '/history.html' || path === '/development.html') page = <CompanyPage section="history" />;
  else if (path === '/platforms.html') page = <div className="work-page work-platforms"><PageHero title="技术平台" english="OUR TECHNOLOGY" image={media.innerBanner} className="work-banner" /><PlatformShowcase /></div>;
  else if (path === '/honor.html') page = <CompanyPage section="honor" />;
  else if (path === '/hzhb.html') page = <CompanyPage section="partners" />;
  else if (path === '/news.html' || path.startsWith('/news_dt/')) page = <CompanyPage section="news" />;
  else if (path === '/contact.html') page = <ContactPage mode="contact" />;
  else if (path === '/message.html') page = <ContactPage mode="message" />;
  else if (path === '/rczp.html') page = <ContactPage mode="contact" />;
  else {
    const service = services.find((item) => item.href === path);
    const alias = serviceAliases[path];
    if (service || alias || path === '/products_1/2.html') page = <ServicePage category={service?.id || alias?.category || 'all'} initialType={alias?.initialType} />;
    else page = <div className="empty-page"><h1>页面未找到</h1><p>你访问的页面不存在或已移动。</p><a className="more-link" href="/">返回首页 →</a></div>;
  }
  return <><Header isHome={isHome} /><main className="site-main">{page}</main><Footer /><ContactWidget /><BrandIntro /></>;
}
