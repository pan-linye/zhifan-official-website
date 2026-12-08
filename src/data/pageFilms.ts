import { heroFilms } from './media';
import { businessPageHref, serviceAliases, services, type ServiceKey } from './site';

export type PageFilmKey = ServiceKey | 'company';
export type PageFilm = { key: PageFilmKey; title: string; src: string; efficientSrc?: string; poster: string };

// The approved brand films provide a working preview while the seven page films are produced.
// Replace src, efficientSrc and poster together when a matching commissioned film is delivered.
const filmByKey: Record<PageFilmKey, PageFilm> = {
  training: { ...heroFilms[0], key: 'training', title: '把创作练成作品' },
  ai: { ...heroFilms[0], key: 'ai', title: '想象的连续体' },
  distribution: { ...heroFilms[1], key: 'distribution', title: '故事越过边界' },
  youth: { ...heroFilms[2], key: 'youth', title: '小小想象，大大世界' },
  marketplace: { ...heroFilms[0], key: 'marketplace', title: '让每份创作相遇' },
  film: { ...heroFilms[1], key: 'film', title: '光打开另一个世界' },
  company: { ...heroFilms[2], key: 'company', title: '向同一个远方' },
};

const companyPaths = new Set(['/about.html', '/history.html', '/development.html', '/honor.html', '/news.html', '/hzhb.html', '/contact.html', '/rczp.html', '/message.html']);

export function getPageFilm(path: string): PageFilm | undefined {
  if (path === businessPageHref) return filmByKey.ai;
  const service = services.find((item) => item.href === path);
  const serviceKey = service?.parentId || service?.id || serviceAliases[path]?.category;
  if (serviceKey) return filmByKey[serviceKey];
  if (path === '/platforms.html') return filmByKey.ai;
  if (companyPaths.has(path) || path.startsWith('/news_dt/')) return filmByKey.company;
  // Work details use their own still artwork; only the portfolio index has a brand film.
  if (path === '/products_1/2.html') return filmByKey.film;
  return undefined;
}
