import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { navigation, serviceAliases, caseStudies, businessPageHref, serviceSectionHref, type Platform, type Service } from '../data/site';
import { useSiteData } from '../data/SiteDataContext';
import { media } from '../data/media';
import './SiteChrome.css';
import { useMotionPreference } from './MotionPreference';
import { MediaImage } from './Media';
import { smoothScrollToTop } from './anchorScroll';
import { useLanguage } from '../i18n/LanguageContext';
import { markMediaFailedAndGetFallback, resolveMediaUrl, useMediaCacheConfig } from '../utils/ossMedia';

type IconName = 'phone' | 'mail' | 'chat' | 'qr' | 'up' | 'menu' | 'close' | 'arrow';
const navigationDamping = 1.38;

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    phone: <path d="M6.6 3h3l1.4 4.3-2 1.7a15 15 0 0 0 6 6l1.7-2L21 14.4v3c0 2-1.4 3.2-3.3 3C10 19.6 4.4 14 3.5 6.3 3.3 4.4 4.6 3 6.6 3Z" />,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 6 9 7 9-7" /></>,
    chat: <><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H8l-5 2 1.5-5A8.5 8.5 0 1 1 21 11.5Z" /><path d="M7 11h.1M12 11h.1M17 11h.1" /></>,
    qr: <><path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h-2zM19 19h2v2h-2zM19 13v3M13 19v2M15 21h1M21 14h-1M13 13h2" /></>,
    up: <path d="m5 15 7-8 7 8Z" />,
    menu: <path d="M3 6h18M3 12h18M3 18h18" />,
    close: <path d="m5 5 14 14M19 5 5 19" />,
    arrow: <path d="m9 5 7 7-7 7" />,
  };
  return <svg viewBox="0 0 24 24" fill={name === 'up' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const navTitlesEn: Record<string, string> = {
  '/': 'Home',
  [businessPageHref]: 'Services',
  '/platforms.html': 'Platforms',
  '/products_1/2.html': 'Works',
  '/about.html': 'About',
  '/contact.html': 'Contact',
};

function getAboutLinks(isEn: boolean) {
  return [
    { title: isEn ? 'About Us' : '关于我们', href: '/about.html#company-about' },
    { title: isEn ? 'Core Team' : '核心团队', href: '/about.html#company-team' },
    { title: isEn ? 'Our Journey' : '发展节点', href: '/about.html#company-history' },
    { title: isEn ? 'News & Insights' : '新闻动态', href: '/about.html#company-news' },
    { title: isEn ? 'Ecosystem' : '生态合作', href: '/about.html#company-partners' },
  ];
}

function getContactLinks(isEn: boolean) {
  return [
    { title: isEn ? 'Contact Us' : '合作联系', href: '/contact.html' },
    { title: isEn ? 'Project Brief' : '项目需求', href: '/message.html' },
  ];
}

function childrenFor(href: string, servicesList: Service[], platformsList: Platform[], isEn: boolean) {
  if (href === businessPageHref) return servicesList.map((service) => ({ title: service.title, href: serviceSectionHref(service.id) }));
  if (href === '/platforms.html') return platformsList.map((platform) => ({ title: platform.title, href: `/platforms.html#${platform.id}` }));
  if (href === '/about.html') return getAboutLinks(isEn);
  if (href === '/contact.html') return getContactLinks(isEn);
  return [];
}

function Brand({ light = false }: { light?: boolean }) {
  const { site } = useSiteData();
  const { isEn, pick } = useLanguage();
  const { company } = site;
  const useCompactEnBrand = isEn && company.shortName === 'Zhifan Tech';
  const primaryMark = useCompactEnBrand ? 'ZHIFAN' : company.shortName;
  const subMark = useCompactEnBrand ? 'TECHNOLOGY' : company.english;
  return <a className={`chrome-brand${light ? ' chrome-brand--light' : ''}`} href="/" aria-label={pick(`${company.shortName}首页`, `${company.shortName} Home`)}>
    <span className="chrome-brand__symbol" aria-hidden="true">
      <MediaImage className="chrome-brand__image chrome-brand__image--color" src={media.logoDark} width="300" height="379" alt="" loading="eager" />
      <MediaImage className="chrome-brand__image chrome-brand__image--light" src={media.logoLight} width="300" height="379" alt="" loading="eager" />
    </span>
    <span className="chrome-brand__wordmark">{primaryMark}<small>{subMark}</small></span>
  </a>;
}

export function Header({ isHome, pathname, hasBanner = true }: { isHome: boolean; pathname?: string; hasBanner?: boolean }) {
  const { reduced } = useMotionPreference();
  const { locale, isEn, toggleLocale, pick } = useLanguage();
  const { site, services, primaryServices, primaryPlatforms, works } = useSiteData();
  const { company } = site;
  const [scrolled, setScrolled] = useState(!hasBanner);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuReady, setMenuReady] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 900px)').matches);
  const [expanded, setExpanded] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const persistedIndicatorPos = useRef<{ x: number; y: number; width: number } | null>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const transparent = hasBanner && !scrolled && !menuOpen;
  const path = pathname ?? window.location.pathname;
  const activeService = services.find((item) => item.href === path)?.id || serviceAliases[path]?.category;
  const activeCase = caseStudies.some((project) => project.href === path) || works.some((project) => project.href === path) || path.startsWith('/works/') || path.startsWith('/products_dt/') || path.startsWith('/pro_d/');
  const legacyAbout = path === '/team.html' || path === '/news.html' || path === '/history.html' || path === '/development.html' || path === '/hzhb.html' || path.startsWith('/news_dt/');

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    let previous: boolean | undefined;
    let frame = 0;
    let observedTarget: Element | null = null;

    const update = () => {
      if (!hasBanner) {
        if (previous !== true) { previous = true; setScrolled(true); }
        return;
      }
      const target = isHome ? document.getElementById('home-business') : document.querySelector('.page-banner');
      if (target && target !== observedTarget) {
        if (observedTarget) resize.unobserve(observedTarget);
        observedTarget = target;
        resize.observe(target);
      }
      const headerBottom = header.getBoundingClientRect().bottom || header.offsetHeight || 68;
      const next = target
        ? (isHome ? target.getBoundingClientRect().top <= headerBottom + 1 : target.getBoundingClientRect().bottom <= headerBottom + 1)
        : window.scrollY > 40;
      if (next === previous) return;
      previous = next;
      setScrolled(next);
    };
    const scheduleMeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(scheduleMeasure);
    resize.observe(header);
    update();
    const hero = document.querySelector('.home-hero');
    if (hero) resize.observe(hero);
    const main = document.querySelector('main');
    const mutation = main ? new MutationObserver(scheduleMeasure) : null;
    mutation?.observe(main!, { childList: true, subtree: true });
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('pageshow', scheduleMeasure);
    window.addEventListener('hashchange', scheduleMeasure);
    window.addEventListener('locationchange', scheduleMeasure);
    window.addEventListener('popstate', scheduleMeasure);
    return () => {
      cancelAnimationFrame(frame);
      mutation?.disconnect();
      resize.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('pageshow', scheduleMeasure);
      window.removeEventListener('hashchange', scheduleMeasure);
      window.removeEventListener('locationchange', scheduleMeasure);
      window.removeEventListener('popstate', scheduleMeasure);
    };
  }, [isHome, hasBanner, path]);

  useLayoutEffect(() => {
    const nav = navRef.current;
    const indicator = indicatorRef.current;
    if (!nav || !indicator) return;
    if (mobile) {
      indicator.dataset.ready = 'false';
      indicator.dataset.visible = 'false';
      delete nav.dataset.pointer;
      return;
    }
    const itemFor = (target: EventTarget | null) => {
      const item = target instanceof Element ? target.closest<HTMLElement>('.chrome-nav__item') : null;
      return item && nav.contains(item) ? item : null;
    };
    const active = itemFor(nav.querySelector('.chrome-nav__row > a[aria-current="page"]'));
    let hovered = itemFor(nav.querySelector('.chrome-nav__item:hover'));
    let focused = document.activeElement?.matches(':focus-visible') ? itemFor(document.activeElement) : null;
    let input: 'rest' | 'pointer' | 'keyboard' = focused ? 'keyboard' : hovered ? 'pointer' : 'rest';
    let frame = 0;
    let motionFrame = 0;
    let lastTick = 0;
    let pointerX: number | null = null;
    let inDropdown = false;
    type Position = { x: number; y: number; width: number };
    const positions = new Map<HTMLElement, Position>();
    let targets: { item: HTMLElement; left: number; right: number; position: Position }[] = [];
    let lastPosition: Position | null = persistedIndicatorPos.current;
    let destination: Position | null = null;
    let suppressedItem: HTMLElement | null = null;
    const position = (target: Position | null) => {
      if (!target) return;
      if (lastPosition?.x === target.x && lastPosition.y === target.y && lastPosition.width === target.width && indicator.style.getPropertyValue('--nav-indicator-width')) return;
      lastPosition = target;
      persistedIndicatorPos.current = target;
      indicator.style.setProperty('--nav-indicator-x', `${target.x}px`);
      indicator.style.setProperty('--nav-indicator-y', `${target.y}px`);
      indicator.style.setProperty('--nav-indicator-width', `${target.width}px`);
    };
    const stopMotion = () => {
      cancelAnimationFrame(motionFrame);
      motionFrame = 0;
      lastTick = 0;
    };
    const animate = (now: number) => {
      motionFrame = 0;
      if (!destination || !lastPosition) return;
      const elapsed = Math.max(0, Math.min(now - lastTick, 64));
      lastTick = now;
      const distance = Math.max(
        Math.abs(destination.x - lastPosition.x),
        Math.abs(destination.y - lastPosition.y),
        Math.abs(destination.width - lastPosition.width),
      );
      if (distance < .2) {
        position(destination);
        lastTick = 0;
        return;
      }
      // Catch up on a fast sweep, then ease into the final position. Retargeting
      // always starts from the visible capsule, without queued or restarted tweens.
      const response = (input === 'pointer' ? 68 - Math.min(distance / 160, 1) * 30 : 70) * navigationDamping;
      const progress = 1 - Math.exp(-elapsed / response);
      position({
        x: lastPosition.x + (destination.x - lastPosition.x) * progress,
        y: lastPosition.y + (destination.y - lastPosition.y) * progress,
        width: lastPosition.width + (destination.width - lastPosition.width) * progress,
      });
      motionFrame = requestAnimationFrame(animate);
    };
    const moveTo = (target: Position | null, instant: boolean) => {
      destination = target;
      const visible = target ? 'true' : 'false';
      if (indicator.dataset.visible !== visible) indicator.dataset.visible = visible;
      if (!target || instant || !lastPosition) {
        stopMotion();
        position(target);
        return;
      }
      if (!motionFrame) {
        lastTick = performance.now();
        motionFrame = requestAnimationFrame(animate);
      }
    };
    const pointerPosition = () => {
      if (inDropdown && hovered) return positions.get(hovered) || null;
      if (pointerX === null) return (hovered && positions.get(hovered)) || (active && positions.get(active)) || null;
      // In a gap the capsule follows the pointer continuously instead of waiting for the next link.
      for (let index = 0; index < targets.length; index += 1) {
        const target = targets[index];
        if (pointerX <= target.right || index === targets.length - 1) return target.position;
        const next = targets[index + 1];
        if (pointerX < next.left) {
          const progress = (pointerX - target.right) / (next.left - target.right);
          return {
            x: target.position.x + (next.position.x - target.position.x) * progress,
            y: target.position.y + (next.position.y - target.position.y) * progress,
            width: target.position.width + (next.position.width - target.position.width) * progress,
          };
        }
      }
      return null;
    };
    const render = (instant = false) => {
      const pointer = input === 'pointer' ? 'true' : 'false';
      if (nav.dataset.pointer !== pointer) nav.dataset.pointer = pointer;
      const item = input === 'keyboard' ? focused || active : active;
      moveTo(input === 'pointer' ? pointerPosition() : (item && positions.get(item)) || null, instant);
    };
    const clearHover = () => {
      if (hovered) delete hovered.dataset.hovered;
      hovered = null;
    };
    const measure = (glideFromPrevious = false) => {
      cancelAnimationFrame(frame);
      if (!glideFromPrevious) stopMotion();
      if (!glideFromPrevious) indicator.dataset.ready = 'false';
      positions.clear();
      targets = [];
      const bounds = nav.getBoundingClientRect();
      nav.querySelectorAll<HTMLAnchorElement>('.chrome-nav__row > a').forEach((link) => {
        const item = itemFor(link);
        if (!item) return;
        const target = link.getBoundingClientRect();
        const value = { x: target.left - bounds.left - 10, y: target.top - bounds.top + (target.height - 44) / 2, width: target.width + 20 };
        positions.set(item, value);
        targets.push({ item, left: target.left, right: target.right, position: value });
      });
      if (hovered && hovered !== suppressedItem && input === 'pointer') hovered.dataset.hovered = 'true';
      render(!glideFromPrevious);
      frame = requestAnimationFrame(() => {
        indicator.getBoundingClientRect();
        indicator.dataset.ready = 'true';
        if (pointerX === null && input !== 'keyboard' && !glideFromPrevious) {
          clearHover();
          hovered = itemFor(nav.querySelector('.chrome-nav__item:hover'));
          input = hovered ? 'pointer' : 'rest';
          if (hovered) hovered.dataset.hovered = 'true';
          render(true);
        }
      });
    };
    const pointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      const item = itemFor(event.target);
      if (item !== suppressedItem) suppressedItem = null;
      if (hovered !== item) {
        clearHover();
        hovered = item;
      }
      if (hovered && hovered !== suppressedItem && hovered.dataset.hovered !== 'true') hovered.dataset.hovered = 'true';
      input = 'pointer';
      pointerX = event.clientX;
      inDropdown = event.target instanceof Element && Boolean(event.target.closest('.chrome-nav__dropdown'));
      render();
    };
    const pointerLeave = () => {
      suppressedItem = null;
      clearHover();
      if (input === 'pointer') {
        focused = document.activeElement?.matches(':focus-visible') ? itemFor(document.activeElement) : null;
        input = focused ? 'keyboard' : 'rest';
      }
      render();
    };
    const onNavClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link) return;
      const item = itemFor(link);
      if (item && link.closest('.chrome-nav__dropdown')) {
        suppressedItem = item;
        delete item.dataset.hovered;
        inDropdown = false;
      }
    };
    const focusIn = (event: FocusEvent) => {
      if (!(event.target instanceof Element) || !event.target.matches(':focus-visible')) return;
      focused = itemFor(event.target);
      input = 'keyboard';
      clearHover();
      render();
    };
    const focusOut = (event: FocusEvent) => {
      focused = itemFor(event.relatedTarget);
      render();
    };
    const keyDown = (event: KeyboardEvent) => {
      if (!['Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      input = 'keyboard';
      focused = itemFor(document.activeElement);
      clearHover();
      render();
    };
    const pageHide = () => {
      cancelAnimationFrame(frame);
      stopMotion();
    };
    const pageShow = () => {
      pageHide();
      clearHover();
      pointerX = null;
      inDropdown = false;
      hovered = itemFor(nav.querySelector('.chrome-nav__item:hover'));
      focused = document.activeElement?.matches(':focus-visible') ? itemFor(document.activeElement) : null;
      input = focused ? 'keyboard' : hovered ? 'pointer' : 'rest';
      measure();
    };
    const hasPreviousPos = Boolean(persistedIndicatorPos.current);
    if (hasPreviousPos) {
      clearHover();
      input = focused ? 'keyboard' : 'rest';
    }
    measure(hasPreviousPos);
    const resize = new ResizeObserver(() => measure(false));
    resize.observe(nav);
    nav.querySelectorAll('.chrome-nav__row > a').forEach((link) => resize.observe(link));
    nav.addEventListener('pointerover', pointerMove);
    nav.addEventListener('pointermove', pointerMove);
    nav.addEventListener('pointerdown', pointerMove);
    nav.addEventListener('pointerleave', pointerLeave);
    nav.addEventListener('click', onNavClick);
    nav.addEventListener('focusin', focusIn);
    nav.addEventListener('focusout', focusOut);
    nav.addEventListener('keydown', keyDown);
    window.addEventListener('pagehide', pageHide);
    window.addEventListener('pageshow', pageShow);
    return () => {
      cancelAnimationFrame(frame);
      stopMotion();
      clearHover();
      delete nav.dataset.pointer;
      resize.disconnect();
      nav.removeEventListener('pointerover', pointerMove);
      nav.removeEventListener('pointermove', pointerMove);
      nav.removeEventListener('pointerdown', pointerMove);
      nav.removeEventListener('pointerleave', pointerLeave);
      nav.removeEventListener('click', onNavClick);
      nav.removeEventListener('focusin', focusIn);
      nav.removeEventListener('focusout', focusOut);
      nav.removeEventListener('keydown', keyDown);
      window.removeEventListener('pagehide', pageHide);
      window.removeEventListener('pageshow', pageShow);
    };
  }, [mobile, path, reduced, locale]);

  useEffect(() => {
    const closeMenu = () => {
      setMenuOpen(false);
      setExpanded('');
    };
    window.addEventListener('locationchange', closeMenu);
    return () => window.removeEventListener('locationchange', closeMenu);
  }, []);

  useEffect(() => {
    const breakpoint = window.matchMedia('(max-width: 900px)');
    const update = () => {
      setMobile(breakpoint.matches);
      if (!breakpoint.matches) { setMenuOpen(false); setMenuReady(false); }
    };
    breakpoint.addEventListener('change', update);
    return () => breakpoint.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMenuOpen(false); menuRef.current?.focus(); }
    };
    const outside = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    headerRef.current?.querySelector<HTMLAnchorElement>('.chrome-nav a')?.focus({ preventScroll: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', outside);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', outside);
    };
  }, [menuOpen]);

  return <header ref={headerRef} onBlur={(event) => { if (menuOpen && !event.currentTarget.contains(event.relatedTarget as Node | null)) setMenuOpen(false); }} className={`chrome-header${transparent ? ' chrome-header--transparent' : ''}${menuReady ? ' chrome-header--menu-ready' : ''}${menuOpen ? ' chrome-header--open' : ''}`}>
    <div className="chrome-header__inner">
      <Brand light={transparent} />
      <nav ref={navRef} id="main-navigation" className="chrome-nav" aria-label={pick('主导航', 'Main navigation')} inert={mobile && !menuOpen} aria-hidden={mobile && !menuOpen ? true : undefined} onClick={(event) => {
        if (!mobile || !menuOpen || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!(event.target instanceof Element) || !event.target.closest('a[href]')) return;
        setMenuOpen(false);
        setExpanded('');
        menuRef.current?.focus({ preventScroll: true });
      }}>
        <span ref={indicatorRef} className="chrome-nav__indicator" aria-hidden="true" />
        {navigation.map((item, index) => {
          const itemTitle = isEn ? (navTitlesEn[item.href] || item.title) : item.title;
          const children = childrenFor(item.href, primaryServices, primaryPlatforms, isEn);
          const submenuId = `navigation-submenu-${index}`;
          const active = item.href === '/' ? isHome : path === item.href
            || children.some((child) => child.href === path)
            || (item.href === businessPageHref && Boolean(activeService))
            || (item.href === '/products_1/2.html' && activeCase)
            || (item.href === '/about.html' && legacyAbout)
            || (item.href === '/contact.html' && path === '/rczp.html');
          return <div className={`chrome-nav__item${expanded === item.href ? ' chrome-nav__item--expanded' : ''}`} key={item.href}>
            <div className="chrome-nav__row">
              <a href={item.href} aria-current={active ? 'page' : undefined}>{itemTitle}</a>
              {children.length > 0 && <button className="chrome-nav__expand" aria-label={isEn ? `${expanded === item.href ? 'Collapse' : 'Expand'} ${itemTitle} submenu` : `${expanded === item.href ? '收起' : '展开'}${itemTitle}子栏目`} aria-expanded={expanded === item.href} aria-controls={submenuId} onClick={() => setExpanded((current) => current === item.href ? '' : item.href)}><Icon name="arrow" /></button>}
            </div>
            {children.length > 0 && <div id={submenuId} className="chrome-nav__dropdown" inert={mobile && expanded !== item.href} aria-hidden={mobile && expanded !== item.href ? true : undefined}><div className="chrome-nav__dropdown-content"><div className="chrome-nav__dropdown-links">{children.map((child) => <a href={child.href} key={child.href}>{child.title}</a>)}</div></div></div>}
          </div>;
        })}
      </nav>
      <div className="chrome-header__actions">
        <button
          type="button"
          className="chrome-lang-switch"
          onClick={toggleLocale}
          aria-label={pick('切换为英文 (Switch to English)', 'Switch to Chinese (切换为中文)')}
          title={pick('Switch to English', '切换为中文')}
        >
          <span className="chrome-lang-switch__item" data-active={!isEn}>中</span>
          <span className="chrome-lang-switch__sep" aria-hidden="true">/</span>
          <span className="chrome-lang-switch__item" data-active={isEn}>EN</span>
        </button>
        {(company.phone || company.email) ? <div className="chrome-header__contact" aria-label={pick('商务联系', 'Business contact')}>
          {company.phone && <a className="chrome-header__telephone" href={`tel:${company.phone.replace(/[^+\d]/g, '')}`} aria-label={pick(`电话咨询 ${company.phone}`, `Call ${company.phone}`)}><Icon name="phone" /><span>{company.phone}</span></a>}
          {company.email && <a className="chrome-header__email" href={`mailto:${company.email}`} aria-label={pick(`商务邮箱 ${company.email}`, `Email ${company.email}`)}><Icon name="mail" /><span>{company.email}</span></a>}
        </div> : <a className="chrome-header__phone" href="/message.html" aria-label={pick('开始合作', "Let's Talk")}><span>{pick('开始合作', "Let's Talk")}</span><Icon name="arrow" /></a>}
      </div>
      <button ref={menuRef} className="chrome-menu-button" aria-label={menuOpen ? pick('关闭导航', 'Close menu') : pick('打开导航', 'Open menu')} aria-expanded={menuOpen} aria-controls="main-navigation" onClick={() => { setMenuReady(true); setMenuOpen((current) => !current); }}><span className="chrome-menu-button__icon" aria-hidden="true"><span /><span /><span /></span></button>
    </div>
  </header>;
}

export function Footer() {
  const { isEn, pick } = useLanguage();
  const { site, primaryServices, primaryPlatforms } = useSiteData();
  const mediaCache = useMediaCacheConfig();
  const { company } = site;
  const footerQrSrc = resolveMediaUrl(company.wechatQr, { kind: 'image' }, mediaCache) || company.wechatQr;
  const aboutLinks = getAboutLinks(isEn);
  const contactLinks = getContactLinks(isEn);
  const columns = [
    { title: pick('业务板块', 'Services'), href: businessPageHref, links: primaryServices.map((service) => ({ title: service.shortTitle, href: serviceSectionHref(service.id) })) },
    { title: pick('技术平台', 'Platforms'), href: '/platforms.html', links: primaryPlatforms.map((platform) => ({ title: platform.title, href: `/platforms.html#${platform.id}` })) },
    { title: pick('关于智帆', 'About'), href: '/about.html', links: aboutLinks },
    { title: pick('携手合作', 'Partner'), href: '/contact.html', links: contactLinks },
  ];
  return <footer className="chrome-footer">
    <div className="chrome-footer__top container"><Brand light /><p className="chrome-footer__vision">{company.vision}</p></div>
    <div className="chrome-footer__main container">
      <div className="chrome-footer__columns">{columns.map((column) => <section key={column.href} className="chrome-footer__column"><h3><a href={column.href}>{column.title}</a></h3>{column.links.map((link) => <a href={link.href} key={link.href}>{link.title}</a>)}</section>)}</div>
      <div className="chrome-footer__contact">
        <h3>{company.name}</h3>
        <p>{company.tagline}</p>
        <p>{company.location}</p>
        {company.address && <p>{company.address}</p>}
        {(company.phone || company.email) && <div className="chrome-footer__channels">
          {company.phone && <a className="chrome-footer__telephone" href={`tel:${company.phone.replace(/[^+\d]/g, '')}`}><span>{pick('联系电话', 'Phone')}</span><strong>{company.phone}</strong></a>}
          {company.email && <a className="chrome-footer__email" href={`mailto:${company.email}`}><span>{pick('商务邮箱', 'Business email')}</span><strong>{company.email}</strong></a>}
        </div>}
        {company.wechatQr && <div className="chrome-footer__qr-inline"><img src={footerQrSrc} alt={company.wechatLabel || pick('官方微信二维码', 'Official WeChat QR Code')} loading="lazy" width="96" height="96" onError={(e) => { const next = markMediaFailedAndGetFallback(e.currentTarget.currentSrc || footerQrSrc, company.wechatQr); if (next && e.currentTarget.src !== next) e.currentTarget.src = next; }} /><span>{company.wechatLabel || pick('扫码联系我们', 'Scan to connect')}</span></div>}
        <a className="chrome-footer__cta" href="/message.html">{pick('聊聊你的项目', 'Discuss Your Project')} <span aria-hidden="true">↗</span></a>
      </div>
    </div>
    <div className="chrome-footer__bottom container">
      <span className="chrome-footer__copyright">
        <span>{pick(`版权所有 © ${new Date().getFullYear()} ${company.name}`, `© ${new Date().getFullYear()} ${company.name}. All rights reserved.`)}</span>
        {company.icp && <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">{company.icp}</a>}
        {company.publicSecurityFiling && <span>{company.publicSecurityFiling}</span>}
      </span>
      <span>{company.footerMotto || pick('创意 · 技术 · 全球视野', 'Creativity · Technology · Global Vision')}</span>
    </div>
  </footer>;
}

export function ContactWidget() {
  const { reduced } = useMotionPreference();
  const { pick } = useLanguage();
  const { site } = useSiteData();
  const mediaCache = useMediaCacheConfig();
  const { company } = site;
  const widgetQrSrc = resolveMediaUrl(company.wechatQr, { kind: 'image' }, mediaCache) || company.wechatQr;
  const [qrOpen, setQrOpen] = useState(false);
  const [canScrollTop, setCanScrollTop] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 900px)').matches);
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const toolsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setCanScrollTop(window.scrollY > 320);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const onMq = () => setMobile(mq.matches);
    const onLoc = () => setPathname(window.location.pathname);
    mq.addEventListener('change', onMq);
    window.addEventListener('locationchange', onLoc);
    window.addEventListener('popstate', onLoc);
    return () => {
      mq.removeEventListener('change', onMq);
      window.removeEventListener('locationchange', onLoc);
      window.removeEventListener('popstate', onLoc);
    };
  }, []);

  useEffect(() => {
    if (!qrOpen) return;
    const onOutside = (event: PointerEvent) => {
      if (!toolsRef.current?.contains(event.target as Node)) setQrOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setQrOpen(false);
    };
    window.addEventListener('pointerdown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [qrOpen]);

  const showPhone = !mobile && Boolean(company.phone);
  const showWechat = Boolean(company.wechatQr);
  const showChat = !mobile && pathname !== '/message.html';
  const hasVisibleTools = showPhone || showWechat || showChat || canScrollTop;

  return <>
    {hasVisibleTools && <div ref={toolsRef} className="chrome-tools" aria-label={pick('快捷操作', 'Quick actions')}>
      {showPhone && <a href={`tel:${company.phone.replace(/[^+\d]/g, '')}`} title={pick(`电话咨询：${company.phone}`, `Call: ${company.phone}`)} aria-label={pick(`拨打咨询电话 ${company.phone}`, `Call ${company.phone}`)}><Icon name="phone" /></a>}
      {showWechat && <button type="button" aria-label={pick('扫码联系', 'WeChat QR Code')} aria-expanded={qrOpen} onClick={() => setQrOpen((v) => !v)}><Icon name="qr" /></button>}
      {showChat && <a href="/message.html" title={pick('提交合作需求', 'Submit Project Brief')} aria-label={pick('填写合作需求', 'Fill out project brief')}><Icon name="chat" /></a>}
      {canScrollTop && <button type="button" title={pick('返回顶部', 'Back to top')} aria-label={pick('返回顶部', 'Back to top')} onClick={() => smoothScrollToTop({ immediate: reduced })}><Icon name="up" /></button>}
      {showWechat && qrOpen && <div className="chrome-tools__qr" role="dialog" aria-label={pick('微信二维码', 'WeChat QR Code')}>
        <button type="button" className="chrome-tools__qr-close" aria-label={pick('关闭二维码', 'Close QR dialog')} onClick={() => setQrOpen(false)}><Icon name="close" /></button>
        <strong>{company.shortName}</strong>
        <img src={widgetQrSrc} alt={company.wechatLabel || pick('官方二维码', 'Official QR Code')} onError={(e) => { const next = markMediaFailedAndGetFallback(e.currentTarget.currentSrc || widgetQrSrc, company.wechatQr); if (next && e.currentTarget.src !== next) e.currentTarget.src = next; }} />
        <span>{company.wechatLabel || pick('扫码联系我们', 'Scan to connect')}</span>
      </div>}
    </div>}
    <div className="chrome-mobile-contact" aria-label={pick('商务联系', 'Business contact')}>
      {company.phone && <a className="chrome-mobile-contact__phone" href={`tel:${company.phone.replace(/[^+\d]/g, '')}`}><span><Icon name="phone" />{pick('电话咨询', 'Call us')}</span><strong>{company.phone}</strong></a>}
      {company.email && <a className="chrome-mobile-contact__email" href={`mailto:${company.email}`}><span><Icon name="mail" />{pick('商务邮箱', 'Email us')}</span><strong>{company.email}</strong></a>}
      {!company.phone && !company.email && <a href="/message.html"><Icon name="chat" />{pick('合作需求', 'Inquire')}</a>}
    </div>
  </>;
}
