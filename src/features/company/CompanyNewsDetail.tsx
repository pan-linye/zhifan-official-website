import { useEffect } from 'react';
import { MediaImage } from '../../components/Media';
import { companyNewsCoverSizes } from '../../data/media';
import { company } from '../../data/site';
import { companyNewsHref } from './news';
import { useCompanyNews } from './useCompanyNews';
import './company-news-detail.css';

function Arrow({ direction = 'right' }: { direction?: 'left' | 'right' | 'external' }) {
  return <svg className={`company-news-detail__arrow company-news-detail__arrow--${direction}`} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={direction === 'external' ? 'M5 19 19 5M6 5h13v13' : 'M4 12h16m-6-6 6 6-6 6'} /></svg>;
}

function ReturnLink() {
  return <a className="company-news-detail__return" href="/news.html" data-news-return><Arrow direction="left" /><span>返回新闻动态</span></a>;
}

export function CompanyNewsDetail({ id }: { id: string }) {
  const { articles, loading, error, refresh } = useCompanyNews();
  const index = articles.findIndex((item) => item.id === id);
  const article = articles[index];
  const previous = articles[index - 1];
  const next = articles[index + 1];

  useEffect(() => {
    document.title = `${article?.title || (loading ? '新闻动态' : error ? '新闻暂时无法加载' : '新闻未找到')} | ${company.shortName}`;
  }, [article?.title, loading, error]);

  if (loading && !article) return <article className="company-news-detail company-news-detail--loading" aria-busy="true" aria-label="正在加载新闻">
    <div className="company-news-detail__shell"><ReturnLink /><div className="company-news-detail__skeleton" role="status"><span className="company-news-detail__sr-only">正在加载新闻</span><span className="company-news-detail__skeleton-title" /><span className="company-news-detail__skeleton-title company-news-detail__skeleton-title--short" /><span className="company-news-detail__skeleton-meta" /><span className="company-news-detail__skeleton-image" /><span className="company-news-detail__skeleton-line" /><span className="company-news-detail__skeleton-line" /></div></div>
  </article>;

  if (!article) return <article className="company-news-detail company-news-detail--empty"><div className="company-news-detail__shell"><ReturnLink /><div className="company-news-detail__empty" role={error ? 'alert' : undefined}>
    <h1>{error ? '新闻暂时无法加载' : '这篇新闻暂未发布'}</h1>
    <p>{error ? '请检查网络连接后重试。' : '可以返回新闻动态，查看其他报道。'}</p>
    {error && <button type="button" className="company-news-detail__retry" onClick={refresh}>重新加载</button>}
  </div></div></article>;

  const body = (article.body || '').trim();
  const blocks = body ? body.split(/\n\s*\n/).map((text) => text.trim()).filter(Boolean) : [];
  const sourceHref = /^https?:\/\//i.test(article.url) ? article.url : undefined;
  const sourceLabel = article.format === 'video' ? '观看原报道' : '查看原文';
  const coverSize = article.cover ? companyNewsCoverSizes[article.cover] || { width: 1600, height: 1000 } : undefined;
  const cover = article.cover && <MediaImage className="company-news-detail__image" src={article.cover} alt={article.format === 'video' ? `${article.title}报道画面` : article.title} {...coverSize} loading="eager" />;

  return <article className="company-news-detail" aria-labelledby="company-news-detail-title">
    <div className="company-news-detail__shell">
      <nav className="company-news-detail__breadcrumb" aria-label="新闻路径"><ReturnLink /><span aria-hidden="true">/</span><span>{article.scope === 'company' ? '智帆动态' : '产业观察'}</span></nav>
      <div key={article.id} className="company-news-detail__content">
        <header className="company-news-detail__header">
          <div className="company-news-detail__meta"><span className="company-news-detail__category">{article.category}</span><span>{article.source}</span><time dateTime={article.date}>{article.date.replaceAll('-', '.')}</time></div>
          <h1 id="company-news-detail-title">{article.title}</h1>
          {article.summary && <p className="company-news-detail__lead">{article.summary}</p>}
        </header>
        {error && <div className="company-news-detail__update-notice" role="status"><span>新闻更新暂未完成。</span><button type="button" onClick={refresh}>重新加载</button></div>}
        {cover && <figure className="company-news-detail__figure">{article.format === 'video' && sourceHref ? <a className="company-news-detail__video-link" href={sourceHref} target="_blank" rel="noopener noreferrer" aria-label={`${sourceLabel}（在新窗口打开）`}>{cover}<span className="company-news-detail__play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="m9 5 11 7-11 7V5Z" /></svg></span><span className="company-news-detail__video-label">观看原报道 <Arrow direction="external" /></span></a> : cover}</figure>}
        {blocks.length > 0 && <div className="company-news-detail__body">{blocks.map((block, blockIndex) => /^##\s+/.test(block) ? <h2 key={blockIndex}>{block.replace(/^##\s+/, '')}</h2> : <p key={blockIndex}>{block}</p>)}</div>}
        {sourceHref && <div className="company-news-detail__source"><a href={sourceHref} target="_blank" rel="noopener noreferrer" aria-label={`${sourceLabel}（${article.source}，在新窗口打开）`}><span>{sourceLabel}</span><Arrow direction="external" /></a></div>}
        <nav className="company-news-detail__pagination" aria-label="相邻新闻">
          {previous ? <a className="company-news-detail__adjacent company-news-detail__adjacent--previous" href={companyNewsHref(previous.id)}><span className="company-news-detail__adjacent-label"><Arrow direction="left" />上一篇</span><span className="company-news-detail__adjacent-title">{previous.title}</span></a> : <span className="company-news-detail__adjacent-placeholder" aria-hidden="true" />}
          {next && <a className="company-news-detail__adjacent company-news-detail__adjacent--next" href={companyNewsHref(next.id)}><span className="company-news-detail__adjacent-label">下一篇<Arrow /></span><span className="company-news-detail__adjacent-title">{next.title}</span></a>}
        </nav>
      </div>
      <div className="company-news-detail__bottom"><ReturnLink /></div>
    </div>
  </article>;
}
