import { useEffect, useMemo } from 'react';
import { MediaImage } from '../../components/Media';
import { companyNewsCoverSizes } from '../../data/media';
import { useSiteData } from '../../data/SiteDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { localizeNewsArticle } from '../../i18n/translations';
import { MediaVideo } from '../../components/Media';
import { companyNewsHref } from './news';
import { useCompanyNews } from './useCompanyNews';
import './company-news-detail.css';

function Arrow({ direction = 'right' }: { direction?: 'left' | 'right' | 'external' }) {
  return <svg className={`company-news-detail__arrow company-news-detail__arrow--${direction}`} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={direction === 'external' ? 'M5 19 19 5M6 5h13v13' : 'M4 12h16m-6-6 6 6-6 6'} /></svg>;
}

function ReturnLink() {
  const { pick } = useLanguage();
  return <a className="company-news-detail__return" href="/about.html#company-news" data-news-return><Arrow direction="left" /><span>{pick('返回新闻动态', 'Back to News')}</span></a>;
}

export function CompanyNewsDetail({ id }: { id: string }) {
  const { isEn, pick } = useLanguage();
  const { site } = useSiteData();
  const { articles: rawArticles, loading, error, refresh } = useCompanyNews();
  const articles = useMemo(() => rawArticles.map((item) => localizeNewsArticle(item, isEn)), [rawArticles, isEn]);
  const index = articles.findIndex((item) => item.id === id);
  const article = articles[index];
  const previous = articles[index - 1];
  const next = articles[index + 1];

  useEffect(() => {
    document.title = `${article?.title || (loading ? pick('新闻动态', 'News & Insights') : error ? pick('新闻暂时无法加载', 'News Unavailable') : pick('新闻未找到', 'Article Not Found'))} | ${site.company.shortName}`;
  }, [article?.title, loading, error, site.company.shortName, pick]);

  if (loading && !article) return <article className="company-news-detail company-news-detail--loading" aria-busy="true" aria-label={pick('正在加载新闻', 'Loading article')}>
    <div className="company-news-detail__shell"><ReturnLink /><div className="company-news-detail__skeleton" role="status"><span className="company-news-detail__sr-only">{pick('正在加载新闻', 'Loading article')}</span><span className="company-news-detail__skeleton-title" /><span className="company-news-detail__skeleton-title company-news-detail__skeleton-title--short" /><span className="company-news-detail__skeleton-meta" /><span className="company-news-detail__skeleton-image" /><span className="company-news-detail__skeleton-line" /><span className="company-news-detail__skeleton-line" /></div></div>
  </article>;

  if (!article) return <article className="company-news-detail company-news-detail--empty"><div className="company-news-detail__shell"><ReturnLink /><div className="company-news-detail__empty" role={error ? 'alert' : undefined}>
    <h1>{error ? pick('新闻暂时无法加载', 'Unable to Load Article') : pick('这篇新闻暂未发布', 'Article Not Available')}</h1>
    <p>{error ? pick('请检查网络连接后重试。', 'Please check your connection and try again.') : pick('可以返回新闻动态，查看其他报道。', 'Return to News & Insights to browse other stories.')}</p>
    {error && <button type="button" className="company-news-detail__retry" onClick={refresh}>{pick('重新加载', 'Reload')}</button>}
  </div></div></article>;

  const body = (article.body || '').trim();
  const blocks = body ? body.split(/\n\s*\n/).map((text) => text.trim()).filter(Boolean) : [];
  const sourceHref = /^https?:\/\//i.test(article.url) ? article.url : undefined;
  const sourceLabel = article.format === 'video' ? pick('观看原报道', 'Watch Original Broadcast') : pick('查看原文', 'Read Original Source');
  const coverSize = article.cover ? companyNewsCoverSizes[article.cover] || { width: 1600, height: 1000 } : undefined;
  const cover = article.cover && <MediaImage className="company-news-detail__image" src={article.cover} alt={article.format === 'video' ? pick(`${article.title}报道画面`, `${article.title} broadcast frame`) : article.title} {...coverSize} loading="eager" />;

  return <article className="company-news-detail" aria-labelledby="company-news-detail-title">
    <div className="company-news-detail__shell">
      <nav className="company-news-detail__breadcrumb" aria-label={pick('新闻路径', 'Article breadcrumb')}><ReturnLink /><span aria-hidden="true">/</span><span>{article.scope === 'company' ? pick('智帆动态', 'Zhifan News') : pick('产业观察', 'Industry')}</span></nav>
      <div key={article.id} className="company-news-detail__content">
        <header className="company-news-detail__header">
          <div className="company-news-detail__meta"><span className="company-news-detail__category">{article.category}</span><span>{article.source}</span><time dateTime={article.date}>{article.date.replaceAll('-', '.')}</time></div>
          <h1 id="company-news-detail-title">{article.title}</h1>
          {article.summary && <p className="company-news-detail__lead">{article.summary}</p>}
        </header>
        {error && <div className="company-news-detail__update-notice" role="status"><span>{pick('新闻更新暂未完成。', 'News refresh incomplete.')}</span><button type="button" onClick={refresh}>{pick('重新加载', 'Reload')}</button></div>}
        {article.video ? (
          <figure className="company-news-detail__figure">
            <MediaVideo className="company-news-detail__player" src={article.video} poster={article.cover || undefined} controls playsInline preload="metadata" />
          </figure>
        ) : (
          cover && <figure className="company-news-detail__figure">{article.format === 'video' && sourceHref ? <a className="company-news-detail__video-link" href={sourceHref} target="_blank" rel="noopener noreferrer" aria-label={pick(`${sourceLabel}（在新窗口打开）`, `${sourceLabel} (opens in a new tab)`)}>{cover}<span className="company-news-detail__play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="m9 5 11 7-11 7V5Z" /></svg></span><span className="company-news-detail__video-label">{pick('观看原报道', 'Watch Original Broadcast')} <Arrow direction="external" /></span></a> : cover}</figure>
        )}
        {blocks.length > 0 && <div className="company-news-detail__body">{blocks.map((block, blockIndex) => /^##\s+/.test(block) ? <h2 key={blockIndex}>{block.replace(/^##\s+/, '')}</h2> : <p key={blockIndex}>{block}</p>)}</div>}
        {sourceHref && <div className="company-news-detail__source"><a href={sourceHref} target="_blank" rel="noopener noreferrer" aria-label={pick(`${sourceLabel}（${article.source}，在新窗口打开）`, `${sourceLabel} (${article.source}, opens in a new tab)`)}><span>{sourceLabel}</span><Arrow direction="external" /></a></div>}
        <nav className="company-news-detail__pagination" aria-label={pick('相邻新闻', 'Adjacent articles')}>
          {previous ? <a className="company-news-detail__adjacent company-news-detail__adjacent--previous" href={companyNewsHref(previous.id)}><span className="company-news-detail__adjacent-label"><Arrow direction="left" />{pick('上一篇', 'Previous')}</span><span className="company-news-detail__adjacent-title">{previous.title}</span></a> : <span className="company-news-detail__adjacent-placeholder" aria-hidden="true" />}
          {next && <a className="company-news-detail__adjacent company-news-detail__adjacent--next" href={companyNewsHref(next.id)}><span className="company-news-detail__adjacent-label">{pick('下一篇', 'Next')}<Arrow /></span><span className="company-news-detail__adjacent-title">{next.title}</span></a>}
        </nav>
      </div>
      <div className="company-news-detail__bottom"><ReturnLink /></div>
    </div>
  </article>;
}
