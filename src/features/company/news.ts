export interface CompanyNewsArticle {
  id: string;
  title: string;
  date: string;
  source: string;
  category: string;
  scope: 'company' | 'industry';
  summary: string;
  body?: string;
  url: string;
  cover?: string;
  format?: 'video';
}

export function companyNewsHref(id: string) {
  return `/news_dt/${encodeURIComponent(id)}.html`;
}
