import { HomePage } from './pages/HomePage';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ServicePage, CasePage } from './pages/WorkPage';
import { PlatformShowcase } from './features/platforms/PlatformShowcase';
import { BusinessOverview } from './features/business/BusinessOverview';
import { PageHero } from './components/PageHero';
import { media } from './data/media';
import { CompanyPage, ContactPage } from './features/company';
import { CompanyNewsDetail } from './features/company/CompanyNewsDetail';
import { Header, Footer, ContactWidget } from './components/SiteChrome';
import { useMotionPreference } from './components/MotionPreference';
import { BrandIntro } from './components/BrandIntro';
import { businessPageHref, caseIdByPath, caseStudies, company, serviceAliases, services } from './data/site';

type SiteLocation = { pathname: string; search: string; hash: string; href: string };
type NavigationKind = 'push' | 'pop' | 'hash';
type ScrollPosition = { x: number; y: number };
type NavigationEntry = { id: string; scroll?: ScrollPosition };
const navigationStateKey = '__zhifanNavigation';
const navigationStorageKey = 'zhifan-navigation-scroll-v1';
const savedPositionLimit = 80;
const companyPaths = new Set(['/about.html', '/history.html', '/development.html', '/news.html', '/hzhb.html']);
const contactPaths = new Set(['/contact.html', '/message.html', '/rczp.html']);

function isScrollPosition(value: unknown): value is ScrollPosition {
  if (!value || typeof value !== 'object') return false;
  const position = value as ScrollPosition;
  return Number.isFinite(position.x) && Number.isFinite(position.y) && Math.abs(position.x) < 1e8 && position.y >= 0 && position.y < 1e8;
}

function readSavedNavigation(): { positions: [string, ScrollPosition][]; newsListScroll: ScrollPosition | null } {
  try {
    const value = JSON.parse(sessionStorage.getItem(navigationStorageKey) || 'null');
    if (value?.version === 1 && Array.isArray(value.positions)) return {
      positions: value.positions.slice(-savedPositionLimit).filter((item: unknown): item is [string, ScrollPosition] => Array.isArray(item)
        && item.length === 2 && typeof item[0] === 'string' && item[0].length <= 128 && isScrollPosition(item[1])),
      newsListScroll: isScrollPosition(value.newsListScroll) ? value.newsListScroll : null,
    };
  } catch { /* Private browsing and unavailable storage retain the history-state fallback. */ }
  return { positions: [], newsListScroll: null };
}

function readLocation(): SiteLocation {
  // Keep old bookmarks usable after removing the qualifications section.
  if (window.location.pathname === '/honor.html') window.history.replaceState(window.history.state, '', '/about.html');
  const { pathname, search, hash } = window.location;
  return { pathname, search, hash, href: `${pathname}${search}${hash}` };
}

function pageGroup(path: string) {
  if (companyPaths.has(path)) return 'company';
  if (contactPaths.has(path)) return 'contact';
  return null;
}

function isSitePage(path: string) {
  return path === '/' || path === '/home.html' || path === businessPageHref || path === '/platforms.html' || path === '/products_1/2.html'
    || Boolean(pageGroup(path) || caseIdByPath[path] || serviceAliases[path])
    || services.some((item) => item.href === path)
    || path.startsWith('/products_dt/') || path.startsWith('/pro_d/') || path.startsWith('/news_dt/');
}

export function App() {
  const { reduced } = useMotionPreference();
  const [location, setLocation] = useState(readLocation);
  const currentLocation = useRef(location);
  const initialHashHandled = useRef(false);
  const pendingNavigation = useRef<{ href: string; scroll: ScrollPosition; focus: Element | null; kind: NavigationKind; sameGroup: boolean; samePage: boolean; revealHash: boolean } | null>(null);
  const [savedNavigation] = useState(readSavedNavigation);
  const positions = useRef(new Map<string, ScrollPosition>(savedNavigation.positions));
  const newsListScroll = useRef(savedNavigation.newsListScroll);
  const [initialScroll] = useState<ScrollPosition | null>(() => {
    const saved = window.history.state?.[navigationStateKey];
    return typeof saved?.id === 'string'
      ? positions.current.get(saved.id) || (isScrollPosition(saved.scroll) ? saved.scroll : null)
      : null;
  });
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
    const retainPosition = (id: string, position: ScrollPosition) => {
      positions.current.delete(id);
      positions.current.set(id, position);
      if (positions.current.size > savedPositionLimit) positions.current.delete(positions.current.keys().next().value!);
    };
    retainPosition(activeEntry.id, initialScroll || scroll());
    let persistTimer = 0;
    let sessionStorageAvailable = true;
    const persistPositions = () => {
      clearTimeout(persistTimer);
      persistTimer = 0;
      const state = window.history.state;
      const position = positions.current.get(activeEntry.id);
      // A small per-entry fallback survives reload even when session storage is denied.
      if (state?.[navigationStateKey]?.id === activeEntry.id && position) {
        try { window.history.replaceState({ ...state, [navigationStateKey]: { ...state[navigationStateKey], scroll: position } }, '', window.location.href); }
        catch { /* A failed persistence write must not interrupt navigation. */ }
      }
      if (!sessionStorageAvailable) return;
      try { sessionStorage.setItem(navigationStorageKey, JSON.stringify({ version: 1, positions: [...positions.current], newsListScroll: newsListScroll.current })); }
      catch { sessionStorageAvailable = false; }
    };
    const schedulePersist = () => {
      clearTimeout(persistTimer);
      // Never serialize the bounded history cache on each animation frame.
      persistTimer = window.setTimeout(persistPositions, 200);
    };
    const initialLocation = readLocation();
    const initialHashEvents = new AbortController();
    let initialHashFrame = 0;
    let initialRestoreDeadline = 0;
    let initialResize: ResizeObserver | undefined;
    let restoringInitialScroll = Boolean(initialScroll);
    const cancelInitialHash = () => {
      cancelAnimationFrame(initialHashFrame);
      clearTimeout(initialRestoreDeadline);
      initialResize?.disconnect();
      restoringInitialScroll = false;
      initialHashEvents.abort();
    };
    const settleInitialHash = () => {
      cancelAnimationFrame(initialHashFrame);
      initialHashFrame = requestAnimationFrame(() => {
        if (readLocation().href === initialLocation.href) {
          if (initialScroll) {
            window.scrollTo({ left: initialScroll.x, top: initialScroll.y, behavior: 'instant' });
            // An asynchronous news list can briefly be shorter than its saved position.
            if (Math.abs(window.scrollY - initialScroll.y) > 2) return;
          } else {
            let id = '';
            try { id = decodeURIComponent(initialLocation.hash.slice(1)); } catch { /* Ignore malformed fragment URLs. */ }
            const target = id ? document.getElementById(id) : null;
            const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
            if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - headerHeight, behavior: 'instant' });
          }
        }
        cancelInitialHash();
      });
    };
    // Restore existing entries before considering their old fragment. Fresh hash
    // links still align once after load, unless the visitor starts operating.
    if (initialScroll || initialLocation.hash) {
      const signal = initialHashEvents.signal;
      for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown']) window.addEventListener(event, cancelInitialHash, { once: true, capture: true, passive: true, signal });
      if (initialScroll) {
        initialResize = new ResizeObserver(settleInitialHash);
        initialResize.observe(document.body);
        initialRestoreDeadline = window.setTimeout(cancelInitialHash, 10000);
      }
      if (document.readyState === 'complete') settleInitialHash();
      else window.addEventListener('load', settleInitialHash, { once: true, signal });
    }
    const rememberScroll = () => {
      // Do not replace an authoritative saved position with the initial clamped viewport.
      if (restoringInitialScroll) return;
      activeEntry = entry();
      const position = scroll();
      retainPosition(activeEntry.id, position);
      if (currentLocation.current.pathname === '/news.html') newsListScroll.current = position;
      schedulePersist();
    };
    const publish = (next: SiteLocation, kind: NavigationKind, targetScroll: ScrollPosition, revealHash = true) => {
      cancelInitialHash();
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
      cancelInitialHash();
      rememberScroll();
      persistPositions();
      const targetScroll = scroll();
      const nextEntry = { id: `${Date.now().toString(36)}-${++sequence}`, scroll: targetScroll };
      originalPushState.call(window.history, { ...(data || {}), [navigationStateKey]: nextEntry }, unused, url);
      activeEntry = nextEntry;
      retainPosition(activeEntry.id, targetScroll);
      schedulePersist();
      publish(readLocation(), 'push', targetScroll, false);
    };
    const onPopState = () => {
      const previous = currentLocation.current;
      const next = readLocation();
      if (!restoringInitialScroll) retainPosition(activeEntry.id, scroll());
      activeEntry = entry();
      const savedScroll = positions.current.get(activeEntry.id) || (isScrollPosition(activeEntry.scroll) ? activeEntry.scroll : null);
      const unchangedPage = previous.pathname === next.pathname;
      const targetScroll = savedScroll || (unchangedPage ? scroll() : { x: 0, y: 0 });
      retainPosition(activeEntry.id, targetScroll);
      persistPositions();
      publish(next, 'pop', targetScroll);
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
      const returningToNews = anchor.hasAttribute('data-news-return') && url.pathname === '/news.html';
      // Cold-opened articles have no list position yet; locate their list row.
      if (returningToNews && !newsListScroll.current && previous.pathname.startsWith('/news_dt/')) {
        const id = previous.pathname.slice('/news_dt/'.length).replace(/\.html$/, '');
        url.hash = `news-${id}`;
      }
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
      cancelInitialHash();
      rememberScroll();
      persistPositions();
      const sameGroup = Boolean(pageGroup(previous.pathname) && pageGroup(previous.pathname) === pageGroup(next.pathname));
      let nextScroll = returningToNews && newsListScroll.current ? newsListScroll.current : hashTarget || sameGroup ? scroll() : { x: 0, y: 0 };
      // A shorter panel must not push the viewport into the footer. Keep the
      // hero and tabs in place; deep content links return to the visible tabs.
      if (sameGroup && !hashTarget) {
        const tabs = document.querySelector<HTMLElement>('.company-tabs');
        const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
        if (tabs) nextScroll = { x: nextScroll.x, y: Math.min(nextScroll.y, Math.max(0, tabs.getBoundingClientRect().top + window.scrollY - headerHeight)) };
      }
      activeEntry = { id: `${Date.now().toString(36)}-${++sequence}`, scroll: nextScroll };
      originalPushState.call(window.history, { ...(window.history.state || {}), [navigationStateKey]: activeEntry }, '', next.href);
      retainPosition(activeEntry.id, nextScroll);
      schedulePersist();
      publish(next, hashTarget ? 'hash' : 'push', nextScroll);
    };
    const persistBeforeLeaving = () => { rememberScroll(); persistPositions(); };
    const onVisibilityChange = () => { if (document.hidden) persistBeforeLeaving(); };
    window.history.pushState = trackedPushState;
    window.addEventListener('locationchange', syncLocation);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('scroll', rememberScroll, { passive: true });
    window.addEventListener('pagehide', persistBeforeLeaving);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('click', onAnchorClick);
    return () => {
      cancelInitialHash();
      persistPositions();
      if (window.history.pushState === trackedPushState) window.history.pushState = originalPushState;
      window.history.scrollRestoration = previousRestoration;
      window.removeEventListener('locationchange', syncLocation);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('scroll', rememberScroll);
      window.removeEventListener('pagehide', persistBeforeLeaving);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('click', onAnchorClick);
    };
  }, []);

  useLayoutEffect(() => {
    const pending = pendingNavigation.current;
    if (pending && pending.href !== location.href) return;
    if (!pending && initialHashHandled.current) return;
    initialHashHandled.current = true;
    if (!pending && initialScroll) {
      window.scrollTo({ left: initialScroll.x, top: initialScroll.y, behavior: 'instant' });
      return;
    }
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
    if (services.some((item) => item.href === path) || serviceAliases[path] || path.startsWith('/news_dt/')) return;
    const pageNames: Record<string, string> = { '/about.html': new URLSearchParams(location.search).get('section') === 'history' ? '发展节点' : '关于我们', '/history.html': '发展节点', '/development.html': '发展节点', '/hzhb.html': '生态合作', '/news.html': '新闻动态', '/contact.html': '联系我们', '/message.html': '项目需求', '/rczp.html': '联系我们', '/products_1/2.html': '代表作品', '/platforms.html': '技术平台' };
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
  else if (path === '/hzhb.html') page = <CompanyPage section="partners" />;
  else if (path === '/news.html') page = <CompanyPage section="news" />;
  else if (path.startsWith('/news_dt/')) page = <CompanyNewsDetail id={/^\/news_dt\/([a-zA-Z0-9_-]{1,100})\.html$/.exec(path)?.[1] || ''} />;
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
