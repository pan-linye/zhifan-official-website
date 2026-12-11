import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CompanyNewsArticle } from './news';
import { companyNewsHref } from './news';
import { useCompanyNews } from './useCompanyNews';
import { MediaImage } from '../../components/Media';
import { companyNewsCoverSizes } from '../../data/media';
import { smoothScrollToElement } from '../../components/anchorScroll';
import { useLanguage } from '../../i18n/LanguageContext';
import { localizeNewsArticle } from '../../i18n/translations';
import './company-news.css';

type NewsFilter = 'all' | 'company' | 'industry';

function NewsGrid({ articles }: { articles: readonly CompanyNewsArticle[] }) {
  const { pick } = useLanguage();
  return <ul className="company-news-grid">{articles.map((article) => <li key={article.id} id={`news-${article.id}`} className="company-news-card">
    <a className="company-news-card__link" href={companyNewsHref(article.id)} aria-label={pick(`阅读：${article.title}`, `Read: ${article.title}`)}>
      <div className={`company-news-card__media${article.cover ? '' : ' company-news-card__media--text'}`}>
        {article.cover ? (
          <MediaImage
            className="company-news-card__cover"
            src={article.cover}
            alt=""
            {...(companyNewsCoverSizes[article.cover] || { width: 800, height: 500 })}
          />
        ) : (
          <div className="company-news-card__placeholder" aria-hidden="true">
            <span>{article.scope === 'industry' ? 'INDUSTRY INSIGHT' : 'ZHIFAN NEWS'}</span>
            <strong>{article.category}</strong>
          </div>
        )}
        <span className={`company-news-card__badge company-news-card__badge--${article.scope}`}>
          {article.scope === 'industry' ? pick('产业观察', 'Industry') : pick('智帆动态', 'Zhifan News')}
        </span>
      </div>
      <div className="company-news-card__body">
        <div className="company-news-card__meta">
          <time dateTime={article.date}>{article.date.replaceAll('-', '.')}</time>
          <span className="company-news-card__dot" aria-hidden="true">·</span>
          <span className="company-news-card__source">{article.source}</span>
          {article.format === 'video' && <span className="company-news-card__video-tag">{pick('视频', 'Video')}</span>}
        </div>
        <h3 className="company-news-card__title">{article.title}</h3>
        <div className="company-news-card__footer">
          <span className="company-news-card__cta">
            <span>{pick('阅读全文', 'Read Article')}</span>
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg>
          </span>
        </div>
      </div>
    </a>
  </li>)}</ul>;
}

function CompactNewsList({ articles }: { articles: readonly CompanyNewsArticle[] }) {
  const { pick } = useLanguage();
  return <ul className="company-news-list">{articles.map((article) => <li key={article.id} id={`news-${article.id}`}>
    <a className="company-news-link" href={companyNewsHref(article.id)} aria-label={pick(`阅读：${article.title}`, `Read: ${article.title}`)}>
      <time className="company-news-date" dateTime={article.date}>{article.date.replaceAll('-', '.')}</time>
      <div className="company-news-copy">
        <div className="company-news-meta"><span>{article.source}</span><span className="company-news-category">{article.category}{article.format === 'video' ? pick(' · 视频', ' · Video') : ''}</span></div>
        <h3 className="company-news-title">{article.title}</h3>
        <p className="company-news-summary">{article.summary}</p>
      </div>
      <span className="company-news-open"><span>{pick('阅读新闻', 'Read')}</span><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" /></svg></span>
    </a>
  </li>)}</ul>;
}

export function CompanyNews({ compact = false }: { compact?: boolean }) {
  const uid = useId();
  const { isEn, pick } = useLanguage();
  const { articles: rawArticles, loading, error, refresh } = useCompanyNews();
  const articles = useMemo(() => rawArticles.map((item) => localizeNewsArticle(item, isEn)), [rawArticles, isEn]);
  const [filter, setFilter] = useState<NewsFilter>('all');
  const pendingHash = useRef({
    hash: window.location.hash,
    active: !compact && (window.location.pathname === '/news.html' || window.location.pathname === '/about.html') && window.location.hash.startsWith('#news-'),
  });

  useEffect(() => {
    if (!pendingHash.current.active) return;
    const events = new AbortController();
    const cancel = () => { pendingHash.current.active = false; events.abort(); };
    for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
      window.addEventListener(event, cancel, { once: true, capture: true, passive: true, signal: events.signal });
    }
    return () => events.abort();
  }, []);

  useLayoutEffect(() => {
    if (loading || !pendingHash.current.active) return;
    const { hash } = pendingHash.current;
    pendingHash.current.active = false;
    if ((window.location.pathname !== '/news.html' && window.location.pathname !== '/about.html') || window.location.hash !== hash) return;
    let id = '';
    try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
    const target = document.getElementById(id);
    if (target) {
      smoothScrollToElement(target, { immediate: true });
    }
  }, [articles, loading]);

  const companyArticles = useMemo(() => articles.filter((article) => article.scope === 'company'), [articles]);
  const industryArticles = useMemo(() => articles.filter((article) => article.scope === 'industry'), [articles]);
  const visibleArticles = useMemo(() => {
    if (filter === 'company') return companyArticles;
    if (filter === 'industry') return industryArticles;
    return articles;
  }, [articles, companyArticles, industryArticles, filter]);

  const filterOptions: { key: NewsFilter; label: string; count: number; note?: string }[] = [
    { key: 'all', label: pick('全部动态', 'All'), count: articles.length },
    { key: 'company', label: pick('智帆动态', 'Zhifan'), count: companyArticles.length },
    { key: 'industry', label: pick('产业观察', 'Industry'), count: industryArticles.length, note: pick('来自基地与行业的公开报道', 'Public reports from the base and industry') },
  ];

  return <section className={`company-news${compact ? ' company-news--compact' : ''}`} aria-labelledby={`${uid}-title`}>
    <div className={`container${compact ? '' : ' company-shell'}`}>
      {compact ? (
        <div className="company-news-heading">
          <div><p className="company-news-eyebrow">NEWS &amp; INSIGHTS</p><h2 id={`${uid}-title`}>{pick('新闻动态', 'News & Insights')}</h2></div>
          <a className="more-link" href="/about.html#company-news">{pick('全部新闻', 'All News')} <span aria-hidden="true">→</span></a>
        </div>
      ) : (
        <header className="company-chapter-head company-news-chapter-head">
          <div className="company-chapter-head__main">
            <p className="company-chapter-kicker"><span className="company-chapter-index">04</span>NEWS &amp; INSIGHTS</p>
            <h2 id={`${uid}-title`}>{pick('新闻动态', 'News & Insights')}</h2>
          </div>
          {!loading && articles.length > 0 && (
            <div className="company-news-toolbar">
              <div className="company-news-filters" role="tablist" aria-label={pick('新闻分类筛选', 'Filter news by category')}>
                {filterOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === option.key}
                    className={`company-news-filter${filter === option.key ? ' is-active' : ''}`}
                    onClick={() => setFilter(option.key)}
                  >
                    <span>{option.label}</span>
                    <small>{option.count}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </header>
      )}
      {loading && <div className="company-news-loading" role="status" aria-label={pick('正在加载新闻', 'Loading news')}><span /><span /><span /></div>}
      {error && <div className="company-news-notice" role="status">{articles.length ? pick('新闻更新暂未完成。', 'News refresh incomplete.') : pick('新闻暂时无法加载。', 'Unable to load news right now.')}<button type="button" onClick={refresh}>{pick('重新加载', 'Reload')}</button></div>}
      {!loading && !error && articles.length === 0 && <p className="company-news-notice">{pick('新闻即将更新。', 'News updates coming soon.')}</p>}
      {!loading && articles.length > 0 && (compact ? <CompactNewsList articles={companyArticles.slice(0, 3)} /> : <NewsGrid articles={visibleArticles} />)}
    </div>
  </section>;
}
