import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { company, navigation, services, primaryServices, serviceAliases, caseStudies, primaryPlatforms, businessPageHref, serviceSectionHref } from '../data/site';
import { media } from '../data/media';
import './SiteChrome.css';
import { useMotionPreference } from './MotionPreference';
import { MediaImage } from './Media';

type IconName = 'phone' | 'chat' | 'qr' | 'up' | 'menu' | 'close' | 'arrow';
const navigationDamping = 1.2;

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    phone: <path d="M6.6 3h3l1.4 4.3-2 1.7a15 15 0 0 0 6 6l1.7-2L21 14.4v3c0 2-1.4 3.2-3.3 3C10 19.6 4.4 14 3.5 6.3 3.3 4.4 4.6 3 6.6 3Z" />,
    chat: <><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H8l-5 2 1.5-5A8.5 8.5 0 1 1 21 11.5Z" /><path d="M7 11h.1M12 11h.1M17 11h.1" /></>,
    qr: <><path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h-2zM19 19h2v2h-2zM19 13v3M13 19v2M15 21h1M21 14h-1M13 13h2" /></>,
    up: <path d="m5 15 7-8 7 8Z" />,
    menu: <path d="M3 6h18M3 12h18M3 18h18" />,
    close: <path d="m5 5 14 14M19 5 5 19" />,
    arrow: <path d="m9 5 7 7-7 7" />,
  };
  return <svg viewBox="0 0 24 24" fill={name === 'up' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const aboutLinks = [
  { title: '公司介绍', href: '/about.html' },
  { title: '发展节点', href: '/history.html' },
  { title: '荣誉资质', href: '/honor.html' },
  { title: '新闻动态', href: '/news.html' },
  { title: '生态合作', href: '/hzhb.html' },
];
const contactLinks = [
  { title: '合作联系', href: '/contact.html' },
  { title: '项目需求', href: '/message.html' },
];

function childrenFor(href: string) {
  if (href === businessPageHref) return primaryServices.map((service) => ({ title: service.title, href: serviceSectionHref(service.id) }));
  if (href === '/platforms.html') return primaryPlatforms.map((platform) => ({ title: platform.title, href: `/platforms.html#${platform.id}` }));
  if (href === '/about.html') return aboutLinks;
  if (href === '/contact.html') return contactLinks;
  return [];
}

function Brand({ light = false }: { light?: boolean }) {
  return <a className={`chrome-brand${light ? ' chrome-brand--light' : ''}`} href="/" aria-label={`${company.shortName}首页`}>
    <span className="chrome-brand__symbol" aria-hidden="true">
      <MediaImage className="chrome-brand__image chrome-brand__image--color" src={media.logoDark} width="300" height="379" alt="" loading="eager" />
      <MediaImage className="chrome-brand__image chrome-brand__image--light" src={media.logoLight} width="300" height="379" alt="" loading="eager" />
    </span>
    <span className="chrome-brand__wordmark">{company.shortName}<small>{company.english}</small></span>
  </a>;
}

export function Header({ isHome }: { isHome: boolean }) {
  const { reduced } = useMotionPreference();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuReady, setMenuReady] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 900px)').matches);
  const [expanded, setExpanded] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const transparent = !scrolled && !menuOpen;
  const path = window.location.pathname;
  const activeService = services.find((item) => item.href === path)?.id || serviceAliases[path]?.category;
  const activeCase = caseStudies.some((project) => project.href === path) || path.startsWith('/products_dt/') || path.startsWith('/pro_d/');
  const legacyAbout = path === '/honor.html' || path === '/news.html' || path === '/history.html' || path === '/development.html' || path === '/hzhb.html' || path.startsWith('/news_dt/');

  useLayoutEffect(() => {
    const business = isHome ? document.getElementById('home-business') : document.querySelector('.page-banner');
    const header = headerRef.current;
    if (!business || !header) { setScrolled(true); return; }
    let threshold = Number.POSITIVE_INFINITY;
    let previous: boolean | undefined;
    let frame = 0;
    const update = () => {
      const next = window.scrollY + 1 >= threshold;
      if (next === previous) return;
      previous = next;
      setScrolled(next);
    };
    const measure = () => {
      const bounds = business.getBoundingClientRect();
      threshold = (isHome ? bounds.top : bounds.bottom) + window.scrollY - header.getBoundingClientRect().bottom;
      update();
    };
    const scheduleMeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(header);
    resize.observe(business);
    const hero = document.querySelector('.home-hero');
    if (hero) resize.observe(hero);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('pageshow', scheduleMeasure);
    window.addEventListener('hashchange', scheduleMeasure);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('pageshow', scheduleMeasure);
      window.removeEventListener('hashchange', scheduleMeasure);
    };
  }, [isHome, path]);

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
    let lastPosition: Position | null = null;
    let destination: Position | null = null;
    const position = (target: Position | null) => {
      if (!target) return;
      if (lastPosition?.x === target.x && lastPosition.y === target.y && lastPosition.width === target.width) return;
      lastPosition = target;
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
      if (!target || instant || reduced || !lastPosition) {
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
    const measure = () => {
      cancelAnimationFrame(frame);
      stopMotion();
      indicator.dataset.ready = 'false';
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
      if (hovered && input === 'pointer') hovered.dataset.hovered = 'true';
      render(true);
      frame = requestAnimationFrame(() => {
        indicator.getBoundingClientRect();
        indicator.dataset.ready = 'true';
        // A new document may establish :hover only after React has inserted the links.
        if (pointerX === null && input !== 'keyboard') {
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
      if (hovered !== item) {
        clearHover();
        hovered = item;
      }
      if (hovered && hovered.dataset.hovered !== 'true') hovered.dataset.hovered = 'true';
      input = 'pointer';
      pointerX = event.clientX;
      inDropdown = event.target instanceof Element && Boolean(event.target.closest('.chrome-nav__dropdown'));
      render();
    };
    const pointerLeave = () => {
      clearHover();
      if (input === 'pointer') {
        focused = document.activeElement?.matches(':focus-visible') ? itemFor(document.activeElement) : null;
        input = focused ? 'keyboard' : 'rest';
      }
      render();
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
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(nav);
    nav.querySelectorAll('.chrome-nav__row > a').forEach((link) => resize.observe(link));
    nav.addEventListener('pointerover', pointerMove);
    nav.addEventListener('pointermove', pointerMove);
    nav.addEventListener('pointerdown', pointerMove);
    nav.addEventListener('pointerleave', pointerLeave);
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
      nav.removeEventListener('focusin', focusIn);
      nav.removeEventListener('focusout', focusOut);
      nav.removeEventListener('keydown', keyDown);
      window.removeEventListener('pagehide', pageHide);
      window.removeEventListener('pageshow', pageShow);
    };
  }, [mobile, path, reduced]);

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
      <nav ref={navRef} id="main-navigation" className="chrome-nav" aria-label="主导航" inert={mobile && !menuOpen} aria-hidden={mobile && !menuOpen ? true : undefined} onClick={(event) => {
        if (!mobile || !menuOpen || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!(event.target instanceof Element) || !event.target.closest('a[href]')) return;
        setMenuOpen(false);
        setExpanded('');
        menuRef.current?.focus({ preventScroll: true });
      }}>
        <span ref={indicatorRef} className="chrome-nav__indicator" aria-hidden="true" />
        {navigation.map((item, index) => {
          const children = childrenFor(item.href);
          const submenuId = `navigation-submenu-${index}`;
          const active = item.href === '/' ? isHome : path === item.href
            || children.some((child) => child.href === path)
            || (item.href === businessPageHref && Boolean(activeService))
            || (item.href === '/products_1/2.html' && activeCase)
            || (item.href === '/about.html' && legacyAbout)
            || (item.href === '/contact.html' && path === '/rczp.html');
          return <div className={`chrome-nav__item${expanded === item.href ? ' chrome-nav__item--expanded' : ''}`} key={item.href}>
            <div className="chrome-nav__row">
              <a href={item.href} aria-current={active ? 'page' : undefined}>{item.title}</a>
              {children.length > 0 && <button className="chrome-nav__expand" aria-label={`${expanded === item.href ? '收起' : '展开'}${item.title}子栏目`} aria-expanded={expanded === item.href} aria-controls={submenuId} onClick={() => setExpanded((current) => current === item.href ? '' : item.href)}><Icon name="arrow" /></button>}
            </div>
            {children.length > 0 && <div id={submenuId} className="chrome-nav__dropdown" inert={mobile && expanded !== item.href} aria-hidden={mobile && expanded !== item.href ? true : undefined}><div className="chrome-nav__dropdown-content"><div className="chrome-nav__dropdown-links">{children.map((child) => <a href={child.href} key={child.href}>{child.title}</a>)}</div></div></div>}
          </div>;
        })}
      </nav>
      <a className="chrome-header__phone" href="/message.html" aria-label="开始合作"><span>开始合作</span><Icon name="arrow" /></a>
      <button ref={menuRef} className="chrome-menu-button" aria-label={menuOpen ? '关闭导航' : '打开导航'} aria-expanded={menuOpen} aria-controls="main-navigation" onClick={() => { setMenuReady(true); setMenuOpen((current) => !current); }}><span className="chrome-menu-button__icon" aria-hidden="true"><span /><span /><span /></span></button>
    </div>
  </header>;
}

export function Footer() {
  const columns = [
    { title: '业务板块', href: businessPageHref, links: primaryServices.map((service) => ({ title: service.shortTitle, href: serviceSectionHref(service.id) })) },
    { title: '技术平台', href: '/platforms.html', links: primaryPlatforms.map((platform) => ({ title: platform.title, href: `/platforms.html#${platform.id}` })) },
    { title: '关于智帆', href: '/about.html', links: aboutLinks },
    { title: '携手合作', href: '/contact.html', links: contactLinks },
  ];
  return <footer className="chrome-footer">
    <div className="chrome-footer__top container"><Brand light /><p className="chrome-footer__vision">{company.vision}</p></div>
    <div className="chrome-footer__main container">
      <div className="chrome-footer__columns">{columns.map((column) => <section key={column.title} className="chrome-footer__column"><h3><a href={column.href}>{column.title}</a></h3>{column.links.map((link) => <a href={link.href} key={link.href}>{link.title}</a>)}</section>)}</div>
      <div className="chrome-footer__contact"><h3>{company.name}</h3><p>{company.tagline}</p><p>{company.location}</p><a className="chrome-footer__cta" href="/message.html">聊聊你的项目 <span aria-hidden="true">↗</span></a></div>
    </div>
    <div className="chrome-footer__bottom container"><span>版权所有 © {new Date().getFullYear()} {company.name}</span><span>创意 · 技术 · 全球视野</span></div>
  </footer>;
}

export function ContactWidget() {
  const { reduced } = useMotionPreference();
  return <>
    <div className="chrome-tools" aria-label="快捷操作">
      <a href="/message.html" aria-label="填写合作需求"><Icon name="chat" /></a>
      <button aria-label="返回顶部" onClick={() => window.scrollTo({top:0,behavior:reduced ? 'instant' : 'smooth'})}><Icon name="up" /></button>
    </div>
    <div className="chrome-mobile-contact"><a href="/">首页</a><a href="/products_1/2.html">代表作品</a><a href="/message.html"><Icon name="chat" />合作需求</a></div>
  </>;
}
