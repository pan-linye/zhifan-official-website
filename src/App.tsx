import { HomePage } from './pages/HomePage';
import { useEffect, useRef } from 'react';
import { ServicePage, CasePage, PlatformsPage } from './pages/WorkPage';
import { CompanyPage, ContactPage } from './features/company';
import { Header, Footer, ContactWidget } from './components/SiteChrome';
import { useMotionPreference } from './components/MotionPreference';
import { caseIdByPath, caseStudies, company, serviceAliases, services } from './data/site';

export function App() {
  const { reduced } = useMotionPreference();
  const anchorPath = useRef<string | null>(null);
  const path = window.location.pathname;
  const isHome = path === '/' || path === '/home.html';
  const legacyCaseId = path.startsWith('/products_dt/') || path.startsWith('/pro_d/') ? path.split('/').pop()?.replace('.html', '') : undefined;
  const caseId = caseIdByPath[path] || caseStudies.find((item) => item.id === legacyCaseId)?.id;
  useEffect(() => {
    let frame = 0;
    const revealHash = (smooth = false) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let id: string;
        try { id = decodeURIComponent(window.location.hash.slice(1)); } catch { return; }
        const target = id ? document.getElementById(id) : null;
        if (!target) return;
        const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
        window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - headerHeight - (id === 'home-business' ? 0 : 20), behavior: smooth ? 'smooth' : 'instant' });
      });
    };
    if (anchorPath.current !== path) {
      anchorPath.current = path;
      revealHash();
    }
    const onHashChange = () => revealHash(!reduced);
    const onAnchorClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname !== path || url.search !== window.location.search || !url.hash) return;
      let id: string;
      try { id = decodeURIComponent(url.hash.slice(1)); } catch { return; }
      if (!document.getElementById(id)) return;
      event.preventDefault();
      if (window.location.hash !== url.hash) window.history.pushState(window.history.state, '', url.hash);
      revealHash(!reduced);
    };
    window.addEventListener('hashchange', onHashChange);
    document.addEventListener('click', onAnchorClick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('click', onAnchorClick);
    };
  }, [path, reduced]);
  useEffect(() => {
    const pageNames: Record<string, string> = { '/about.html': '公司介绍', '/honor.html': '公司介绍', '/hzhb.html': '生态合作', '/news.html': '公司介绍', '/contact.html': '合作联系', '/message.html': '项目需求', '/rczp.html': '合作联系', '/products_1/2.html': '代表作品', '/platforms.html': '技术平台' };
    const service = services.find((item) => item.href === path || item.id === serviceAliases[path]?.category);
    const project = caseStudies.find((item) => item.id === caseId);
    const title = isHome ? company.tagline : pageNames[path] || service?.title || project?.title || (path.startsWith('/news_dt/') ? '公司介绍' : '页面未找到');
    document.title = `${title} | ${company.shortName}`;
  }, [path, isHome, caseId]);
  let page;
  if (isHome) page = <HomePage />;
  else if (caseId) page = <CasePage id={caseId} />;
  else if (path.startsWith('/products_dt/') || path.startsWith('/pro_d/')) page = <CasePage id={path.split('/').pop()?.replace('.html', '') || ''} />;
  else if (path === '/about.html') page = <CompanyPage section="about" />;
  else if (path === '/platforms.html') page = <PlatformsPage />;
  else if (path === '/honor.html') page = <CompanyPage section="about" />;
  else if (path === '/hzhb.html') page = <CompanyPage section="partners" />;
  else if (path === '/news.html' || path.startsWith('/news_dt/')) page = <CompanyPage section="about" />;
  else if (path === '/contact.html') page = <ContactPage mode="contact" />;
  else if (path === '/message.html') page = <ContactPage mode="message" />;
  else if (path === '/rczp.html') page = <ContactPage mode="contact" />;
  else {
    const service = services.find((item) => item.href === path);
    const alias = serviceAliases[path];
    if (service || alias || path === '/products_1/2.html') page = <ServicePage category={service?.id || alias?.category || 'all'} initialType={alias?.initialType} />;
    else page = <div className="empty-page"><h1>页面未找到</h1><p>你访问的页面不存在或已移动。</p><a className="more-link" href="/">返回首页 →</a></div>;
  }
  return <><Header isHome={isHome} /><main className="site-main">{page}</main><Footer /><ContactWidget /></>;
}
