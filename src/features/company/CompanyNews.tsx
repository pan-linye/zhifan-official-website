import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import type { CompanyNewsArticle } from './news';
import { companyNewsHref } from './news';
import { useCompanyNews } from './useCompanyNews';
import { MediaImage } from '../../components/Media';
import { companyNewsCoverSizes } from '../../data/media';
import './company-news.css';

function NewsList({ articles, compact = false }: { articles: readonly CompanyNewsArticle[]; compact?: boolean }) {
  const Title = compact ? 'h3' : 'h4';
  return <ul className="company-news-list">{articles.map((article) => <li key={article.id} id={`news-${article.id}`}>
    <a className={`company-news-link${article.cover && !compact ? ' company-news-link--cover' : ''}`} href={companyNewsHref(article.id)} aria-label={`阅读：${article.title}`}>
      <time className="company-news-date" dateTime={article.date}>{article.date.replaceAll('-', '.')}</time>
      {article.cover && !compact && <MediaImage className="company-news-cover" src={article.cover} alt="" {...(companyNewsCoverSizes[article.cover] || { width: 400, height: 250 })} />}
      <div className="company-news-copy">
        <div className="company-news-meta"><span>{article.source}</span><span className="company-news-category">{article.category}{article.format === 'video' ? ' · 视频' : ''}</span></div>
        <Title className="company-news-title">{article.title}</Title>
        <p className="company-news-summary">{article.summary}</p>
      </div>
      <span className="company-news-open"><span>阅读新闻</span><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" /></svg></span>
    </a>
  </li>)}</ul>;
}

export function CompanyNews({ compact = false }: { compact?: boolean }) {
  const uid = useId();
  const { articles, loading, error, refresh } = useCompanyNews();
  const pendingHash = useRef({ hash: window.location.hash, active: !compact && window.location.pathname === '/news.html' && window.location.hash.startsWith('#news-') });
  useEffect(() => {
    if (!pendingHash.current.active) return;
    const events = new AbortController();
    const cancel = () => { pendingHash.current.active = false; events.abort(); };
    for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown']) window.addEventListener(event, cancel, { once: true, capture: true, passive: true, signal: events.signal });
    return () => events.abort();
  }, []);
  useLayoutEffect(() => {
    if (loading || !pendingHash.current.active) return;
    const { hash } = pendingHash.current;
    pendingHash.current.active = false;
    if (window.location.pathname !== '/news.html' || window.location.hash !== hash) return;
    let id = '';
    try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
    const target = document.getElementById(id);
    if (target) {
      const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 0;
      window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - headerHeight - 24, behavior: 'instant' });
    }
  }, [articles, loading]);
  const companyArticles = articles.filter((article) => article.scope === 'company');
  const industryArticles = articles.filter((article) => article.scope === 'industry');
  return <section className={`company-news${compact ? ' company-news--compact' : ''}`} aria-labelledby={`${uid}-title`}>
    <div className="container">
      <div className="company-news-heading">
        <div><p className="company-news-eyebrow">NEWS &amp; INSIGHTS</p><h2 id={`${uid}-title`}>新闻动态</h2></div>
        {compact && <a className="more-link" href="/news.html">全部新闻 <span aria-hidden="true">→</span></a>}
      </div>
      {loading && <div className="company-news-loading" role="status" aria-label="正在加载新闻"><span /><span /><span /></div>}
      {error && <div className="company-news-notice" role="status">{articles.length ? '新闻更新暂未完成。' : '新闻暂时无法加载。'}<button type="button" onClick={refresh}>重新加载</button></div>}
      {!loading && !error && articles.length === 0 && <p className="company-news-notice">新闻即将更新。</p>}
      {!loading && (compact ? <NewsList articles={companyArticles.slice(0, 3)} compact /> : <>
        {companyArticles.length > 0 && <section className="company-news-group" aria-labelledby={`${uid}-company`}>
          <h3 className="company-news-group-title" id={`${uid}-company`}>智帆动态</h3>
          <NewsList articles={companyArticles} />
        </section>}
        {industryArticles.length > 0 && <section className="company-news-group" aria-labelledby={`${uid}-industry`}>
          <div className="company-news-group-heading"><h3 className="company-news-group-title" id={`${uid}-industry`}>产业观察</h3><p>来自基地与行业的公开报道</p></div>
          <NewsList articles={industryArticles} />
        </section>}
      </>)}
    </div>
  </section>;
}
