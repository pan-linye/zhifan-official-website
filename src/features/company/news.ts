export interface CompanyNewsArticle {
  id: string;
  title: string;
  date: string;
  source: string;
  category: string;
  scope: 'company' | 'industry';
  summary: string;
  body?: string;
  titleEn?: string;
  sourceEn?: string;
  categoryEn?: string;
  summaryEn?: string;
  bodyEn?: string;
  url: string;
  cover?: string;
  video?: string;
  format?: 'video';
}

export function companyNewsHref(id: string) {
  return `/news_dt/${encodeURIComponent(id)}.html`;
}
