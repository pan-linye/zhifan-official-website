import { HomePage } from './pages/HomePage';
import { lazy, startTransition, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PageHero } from './components/PageHero';
import { preloadAndDecodeImage } from './components/Media';
import { heroFilms, media, referenceBanners } from './data/media';
import { getPageFilm } from './data/pageFilms';
import { Header, Footer, ContactWidget } from './components/SiteChrome';
import { useMotionPreference } from './components/MotionPreference';
import { getStickyOffsetForElement, smoothScrollToElement, smoothScrollToHashId, smoothScrollToTop } from './components/anchorScroll';
import { businessPageHref, caseIdByPath, serviceAliases, services } from './data/site';
import { SiteDataProvider, useSiteData } from './data/SiteDataContext';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';

const loadWorkPage = () => import('./pages/WorkPage');
const loadPlatformShowcase = () => import('./features/platforms/PlatformShowcase');
const loadBusinessOverview = () => import('./features/business/BusinessOverview');
const loadCompanyModule = () => import('./features/company');
const loadCompanyNewsDetail = () => import('./features/company/CompanyNewsDetail');

const ServicePage = lazy(() => loadWorkPage().then((m) => ({ default: m.ServicePage })));
const CasePage = lazy(() => loadWorkPage().then((m) => ({ default: m.CasePage })));
const PlatformShowcase = lazy(loadPlatformShowcase);
const BusinessOverview = lazy(loadBusinessOverview);
const CompanyPage = lazy(() => loadCompanyModule().then((m) => ({ default: m.CompanyPage })));
const ContactPage = lazy(() => loadCompanyModule().then((m) => ({ default: m.ContactPage })));
const CompanyNewsDetail = lazy(() => loadCompanyNewsDetail().then((m) => ({ default: m.CompanyNewsDetail })));

type SiteLocation = { pathname: string; search: string; hash: string; href: string };
type NavigationKind = 'push' | 'pop' | 'hash';
type ScrollPosition = { x: number; y: number };
type NavigationEntry = { id: string; scroll?: ScrollPosition };
const navigationStateKey = '__zhifanNavigation';
const navigationStorageKey = 'zhifan-navigation-scroll-v1';
const savedPositionLimit = 80;
const companyPaths = new Set(['/about.html', '/team.html', '/history.html', '/development.html', '/news.html', '/hzhb.html']);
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
    || path.startsWith('/works/') || path.startsWith('/products_dt/') || path.startsWith('/pro_d/') || path.startsWith('/news_dt/');
}

function prefetchRouteAssets(pathname: string) {
  const film = getPageFilm(pathname);
  if (film?.poster) preloadAndDecodeImage(film.poster);
  if (pathname === '/' || pathname === '/home.html') {
    preloadAndDecodeImage(heroFilms[0]?.poster);
    return;
  }
  preloadAndDecodeImage(media.innerBanner);
  if (pathname === businessPageHref) {
    void loadBusinessOverview();
  } else if (pathname === '/platforms.html') {
    void loadPlatformShowcase();
  } else if (companyPaths.has(pathname)) {
    preloadAndDecodeImage(referenceBanners.company);
    void loadCompanyModule();
  } else if (contactPaths.has(pathname)) {
    preloadAndDecodeImage(referenceBanners.contact);
    void loadCompanyModule();
  } else if (pathname.startsWith('/news_dt/')) {
    void loadCompanyNewsDetail();
  } else if (
    pathname === '/products_1/2.html'
    || pathname.startsWith('/works/')
    || pathname.startsWith('/products_dt/')
    || pathname.startsWith('/pro_d/')
    || Boolean(caseIdByPath[pathname] || serviceAliases[pathname])
    || services.some((item) => item.href === pathname)
  ) {
    void loadWorkPage();
  }
}

function resolveRouteViewKey(path: string) {
  if (path === '/' || path === '/home.html') return 'home';
  if (path === businessPageHref) return 'services';
  if (path === '/platforms.html') return 'platforms';
  const group = pageGroup(path);
  if (group) return group;
  if (path.startsWith('/news_dt/')) return `news:${path}`;
  return `work:${path}`;
}

function AppShell() {
  const { reduced } = useMotionPreference();
  const { pick } = useLanguage();
  const { site, works, worksLoaded } = useSiteData();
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
  const routeViewKey = resolveRouteViewKey(path);
  const mainRef = useRef<HTMLElement>(null);
  const prevRouteViewKey = useRef(routeViewKey);
  const routeAnimRef = useRef<Animation | null>(null);
  const matchedWorkId = /^\/(?:works|products_dt|pro_d)\/([a-zA-Z0-9_-]{1,100})\.html$/.exec(path)?.[1];
  const caseId = caseIdByPath[path] || matchedWorkId;

  // Warm up primary route chunks & hero/banner posters during idle time so top-nav page switches are 0ms instant
  useEffect(() => {
    const onLinkIntent = (event: Event) => {
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      try {
        const url = new URL(anchor.href, window.location.href);
        if (url.origin === window.location.origin && isSitePage(url.pathname)) {
          prefetchRouteAssets(url.pathname);
        }
      } catch { /* Ignore malformed hrefs */ }
    };
    document.addEventListener('pointerover', onLinkIntent, { passive: true });
    document.addEventListener('focusin', onLinkIntent, { passive: true });
    document.addEventListener('touchstart', onLinkIntent, { passive: true });

    let idleId = 0;
    const warmTimer = window.setTimeout(() => {
      const runWarmup = () => {
        preloadAndDecodeImage(media.innerBanner);
        heroFilms.forEach((film) => preloadAndDecodeImage(film.poster));
        void loadBusinessOverview();
        void loadPlatformShowcase();
        void loadCompanyModule();
        void loadWorkPage();
      };
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(runWarmup, { timeout: 1500 });
      } else {
        runWarmup();
      }
    }, 650);

    return () => {
      document.removeEventListener('pointerover', onLinkIntent);
      document.removeEventListener('focusin', onLinkIntent);
      document.removeEventListener('touchstart', onLinkIntent);
      window.clearTimeout(warmTimer);
      if (idleId && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
    };
  }, []);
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
            if (target) {
              const offset = getStickyOffsetForElement(target);
              window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset), behavior: 'instant' });
            }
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
      const prev = currentLocation.current;
      currentLocation.current = next;
      if (next.pathname !== prev.pathname) {
        prefetchRouteAssets(next.pathname);
        startTransition(() => {
          setLocation((previous) => (previous.href === next.href && !pendingNavigation.current ? previous : next));
        });
      } else {
        setLocation((previous) => (previous.href === next.href && !pendingNavigation.current ? previous : next));
      }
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
      const returningToNews = anchor.hasAttribute('data-news-return') && (url.pathname === '/news.html' || url.pathname === '/about.html');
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
          smoothScrollToElement(hashTarget, { lockId: hashTarget.id });
        } else if (url.pathname === businessPageHref) {
          smoothScrollToTop();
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
    return smoothScrollToHashId(id, {
      immediate: reduced || !pending,
      lockId: id,
    });
  }, [location, reduced]);
  // Smooth compositor-driven entrance animation on page view switches
  useLayoutEffect(() => {
    const prevKey = prevRouteViewKey.current;
    prevRouteViewKey.current = routeViewKey;
    if (prevKey === routeViewKey || reduced || document.hidden) return;
    const el = mainRef.current;
    if (!el || typeof el.animate !== 'function') return;
    const interrupted = routeAnimRef.current?.playState === 'running';
    const currentOpacity = interrupted ? getComputedStyle(el).opacity : '0.01';
    routeAnimRef.current?.cancel();
    const anim = el.animate(
      [
        { opacity: currentOpacity, transform: 'translate3d(0, 8px, 0)' },
        { opacity: '1', transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: 290, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    routeAnimRef.current = anim;
    anim.onfinish = () => {
      if (routeAnimRef.current === anim) routeAnimRef.current = null;
    };
  }, [routeViewKey, reduced]);
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && routeAnimRef.current) {
        routeAnimRef.current.finish();
        routeAnimRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  useLayoutEffect(() => () => routeAnimRef.current?.cancel(), []);
  useEffect(() => {
    // 业务页同时管理子项与旧链接标题，避免父级 effect 覆盖已选子项。
    if (services.some((item) => item.href === path) || serviceAliases[path] || path.startsWith('/news_dt/')) return;
    const aboutSection = new URLSearchParams(location.search).get('section');
    const pageNames: Record<string, string> = {
      '/about.html': aboutSection === 'history' ? pick('发展节点', 'Our Journey') : aboutSection === 'team' ? pick('核心团队', 'Core Team') : pick('关于我们', 'About Us'),
      '/team.html': pick('核心团队', 'Core Team'),
      '/history.html': pick('发展节点', 'Our Journey'),
      '/development.html': pick('发展节点', 'Our Journey'),
      '/hzhb.html': pick('生态合作', 'Ecosystem'),
      '/news.html': pick('新闻动态', 'News & Insights'),
      '/contact.html': pick('联系我们', 'Contact Us'),
      '/message.html': pick('项目需求', 'Project Brief'),
      '/rczp.html': pick('联系我们', 'Contact Us'),
      '/products_1/2.html': pick('代表作品', 'Selected Works'),
      '/platforms.html': pick('技术平台', 'Tech Platforms'),
    };
    const service = site.services.find((item) => item.href === path || item.id === serviceAliases[path]?.category);
    const project = works.find((item) => item.id === caseId);
    const title = isHome
      ? site.company.tagline
      : path === businessPageHref
        ? pick('业务板块', 'Business Segments')
        : pageNames[path] || service?.title || project?.title || (caseId && !worksLoaded ? pick('代表作品', 'Selected Works') : path.startsWith('/news_dt/') ? pick('新闻动态', 'News & Insights') : pick('页面未找到', 'Page Not Found'));
    document.title = `${title} | ${site.company.shortName}`;
  }, [path, location.search, isHome, caseId, site.company.shortName, site.company.tagline, site.services, works, worksLoaded, pick]);
  let page;
  let hasPageBanner = true;
  if (isHome) page = <HomePage />;
  else if (path === businessPageHref) page = <BusinessOverview />;
  else if (caseId) { hasPageBanner = false; page = <CasePage id={caseId} />; }
  else if (path === '/about.html') {
    const aboutSection = new URLSearchParams(location.search).get('section');
    page = <CompanyPage section={aboutSection === 'history' ? 'history' : aboutSection === 'team' ? 'team' : 'about'} />;
  }
  else if (path === '/team.html') page = <CompanyPage section="team" />;
  else if (path === '/history.html' || path === '/development.html') page = <CompanyPage section="history" />;
  else if (path === '/platforms.html') page = <div className="work-page work-platforms"><PageHero title={pick('技术平台', 'Tech Platforms')} english="OUR TECHNOLOGY" image={media.innerBanner} className="work-banner" /><PlatformShowcase /></div>;
  else if (path === '/hzhb.html') page = <CompanyPage section="partners" />;
  else if (path === '/news.html') page = <CompanyPage section="news" />;
  else if (path.startsWith('/news_dt/')) { hasPageBanner = false; page = <CompanyNewsDetail id={/^\/news_dt\/([a-zA-Z0-9_-]{1,100})\.html$/.exec(path)?.[1] || ''} />; }
  else if (path === '/contact.html') page = <ContactPage mode="contact" />;
  else if (path === '/message.html') page = <ContactPage mode="message" />;
  else if (path === '/rczp.html') page = <ContactPage mode="contact" />;
  else {
    const service = services.find((item) => item.href === path);
    const alias = serviceAliases[path];
    if (service || alias || path === '/products_1/2.html') page = <ServicePage category={service?.id || alias?.category || 'all'} initialType={alias?.initialType} />;
    else { hasPageBanner = false; page = <div className="empty-page"><h1>{pick('页面未找到', 'Page Not Found')}</h1><p>{pick('你访问的页面不存在或已移动。', 'The page you requested does not exist or has moved.')}</p><a className="more-link" href="/">{pick('返回首页 →', 'Back to Home →')}</a></div>; }
  }
  const suspenseFallback = <div className="site-route-fallback" aria-busy="true">{!isHome && hasPageBanner && <div className="site-route-fallback__banner" />}</div>;
  return <><Header isHome={isHome} pathname={path} hasBanner={isHome || hasPageBanner} /><main ref={mainRef} className="site-main"><Suspense fallback={suspenseFallback}>{page}</Suspense></main><Footer /><ContactWidget /></>;
}

export function App() {
  return <LanguageProvider><SiteDataProvider><AppShell /></SiteDataProvider></LanguageProvider>;
}
