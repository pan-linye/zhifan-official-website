import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const safeHostPattern = /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*|\[[0-9a-fA-F:]+\])(?::\d{1,5})?$/;
const defaultOgImage = '/company/hero-films/hero-02-refraction.poster.jpg';

const legacyCaseByPath = {
  '/products_dt/15.html': 'bespoke',
  '/products_dt/11.html': 'hollow-walls',
  '/products_dt/14.html': 'mad-queen',
  '/pro_d/id/8.html': 'red-sand',
  '/products_dt/12.html': 'garage-shadow',
  '/products_dt/13.html': 'white-robed',
};

const legacyServiceAliases = {
  '/products/3.html': 'training',
  '/products_2/5.html': 'training',
  '/products_2/6.html': 'training',
  '/products_2/7.html': 'training',
  '/products/2.html': 'ai',
  '/products_1/10.html': 'ai',
  '/products_1/3.html': 'ai',
  '/products_1/4.html': 'ai',
  '/products/5.html': 'distribution',
  '/products_4/11.html': 'distribution',
  '/products_4/12.html': 'distribution',
  '/products_4/13.html': 'distribution',
  '/products/1.html': 'youth',
  '/products_3/8.html': 'youth',
  '/products_3/9.html': 'youth',
  '/products_3/14.html': 'youth',
  '/services/marketplace.html': 'ai',
  '/products/4.html': 'ai',
  '/products_1/2.html': 'portfolio',
  '/products_5/15.html': 'film',
  '/products_5/16.html': 'film',
  '/products_5/17.html': 'film',
};

function escapeHtml(raw) {
  return String(raw ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeXml(raw) {
  return escapeHtml(raw);
}

function summarize(raw, maxLen = 150) {
  const clean = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

export function resolvePublicOrigin(req, env = process.env) {
  const configured = (env.PUBLIC_SITE_ORIGIN || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (['http:', 'https:'].includes(parsed.protocol)) return parsed.origin;
    } catch {
      // Fall back to validated host header.
    }
  }
  const rawHost = typeof req?.headers?.host === 'string' ? req.headers.host.trim() : '';
  const host = safeHostPattern.test(rawHost) ? rawHost : '127.0.0.1:8788';
  const proto = req?.socket?.encrypted ? 'https' : 'http';
  return `${proto}://${host}`;
}

function absoluteMediaUrl(origin, rawUrl) {
  const val = String(rawUrl || defaultOgImage).trim() || defaultOgImage;
  if (/^https?:\/\//i.test(val)) return val;
  return `${origin}${val.startsWith('/') ? val : `/${val}`}`;
}

async function readJsonOrNull(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export function createSeoHelper({ env = process.env, siteDataDir, worksDataDir, newsDataDir } = {}) {
  const siteDir = resolve(siteDataDir || env.SITE_DATA_DIR || '.data/site');
  const worksDir = resolve(worksDataDir || env.WORKS_DATA_DIR || '.data/works');
  const newsDir = resolve(newsDataDir || env.NEWS_DATA_DIR || '.data/news');

  const siteSeedUrl = new URL('../content/site.seed.json', import.meta.url);
  const worksSeedUrl = new URL('../content/works.seed.json', import.meta.url);
  const newsSeedUrl = new URL('../content/news.seed.json', import.meta.url);

  async function loadPublicSnapshot() {
    const [storedSite, storedWorks, storedNews, seedSite, seedWorks, seedNews] = await Promise.all([
      readJsonOrNull(join(siteDir, 'config.json')),
      readJsonOrNull(join(worksDir, 'works.json')),
      readJsonOrNull(join(newsDir, 'articles.json')),
      readJsonOrNull(siteSeedUrl),
      readJsonOrNull(worksSeedUrl),
      readJsonOrNull(newsSeedUrl),
    ]);

    const site = storedSite?.site || seedSite || {};
    const rawWorks = Array.isArray(storedWorks?.works) ? storedWorks.works : (Array.isArray(seedWorks) ? seedWorks : []);
    const works = rawWorks
      .filter((w) => w && (w.status === undefined || w.status === 'published'))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const rawArticles = Array.isArray(storedNews?.articles) ? storedNews.articles : (Array.isArray(seedNews) ? seedNews : []);
    const articles = rawArticles
      .filter((a) => a && !a.deletedAt && (a.status === undefined || a.status === 'published'))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    return { site, works, articles };
  }

  function resolveRouteMeta(pathname, snapshot) {
    const company = snapshot.site?.company || {};
    const shortName = company.shortName || '智帆科技';
    const companyName = company.name || '海南智帆科技有限责任公司';
    const tagline = company.tagline || 'AI 视听全产业链服务商';
    const defaultDesc = summarize(
      company.summary || '海南智帆科技，AI 视听全产业链服务商。连接人才实训、AI 内容制作、自研技术平台与全球发行。',
    );
    const services = Array.isArray(snapshot.site?.services) ? snapshot.site.services : [];

    if (pathname === '/' || pathname === '/home.html' || pathname === '/index.html') {
      return {
        status: 200,
        title: `${shortName} | ${tagline}`,
        description: defaultDesc,
        image: defaultOgImage,
        type: 'website',
        canonicalPath: '/',
      };
    }

    if (pathname === '/services.html') {
      return {
        status: 200,
        title: `业务板块 | ${shortName}`,
        description: summarize('围绕 AI 影视职业实训、戏笙 AI 聚合平台、NOVADRAMAS 全球发行、青少年 AI 科创与 AI 影视制作构建一体化服务体系。'),
        image: '/company/hero-brand.webp',
        type: 'website',
        canonicalPath: '/services.html',
      };
    }

    if (pathname === '/platforms.html') {
      return {
        status: 200,
        title: `技术平台 | ${shortName}`,
        description: summarize('探索智帆科技自研技术平台矩阵：戏笙 AI 聚合画布、NOVADRAMAS 短剧发行平台、戏笙审核平台（含剧本大师与戏盒子）、教学平台与分销工具。'),
        image: '/company/hero-production.webp',
        type: 'website',
        canonicalPath: '/platforms.html',
      };
    }

    if (pathname === '/products_1/2.html') {
      return {
        status: 200,
        title: `代表作品 | ${shortName}`,
        description: summarize(`${companyName}代表短剧与 AI 视听作品展映，涵盖多题材海外短剧与影视项目。`),
        image: snapshot.works[0]?.image || defaultOgImage,
        type: 'website',
        canonicalPath: '/products_1/2.html',
      };
    }

    if (['/about.html', '/team.html', '/history.html', '/development.html', '/hzhb.html', '/news.html', '/honor.html'].includes(pathname)) {
      const titles = {
        '/about.html': '关于我们',
        '/team.html': '核心团队',
        '/history.html': '发展历程',
        '/development.html': '发展历程',
        '/hzhb.html': '生态合作',
        '/news.html': '企业动态',
        '/honor.html': '关于我们',
      };
      return {
        status: 200,
        title: `${titles[pathname]} | ${shortName}`,
        description: defaultDesc,
        image: company.companyPoster || '/company/alliance.png',
        type: 'website',
        canonicalPath: '/about.html',
      };
    }

    if (pathname === '/contact.html' || pathname === '/rczp.html') {
      return {
        status: 200,
        title: `联系我们 | ${shortName}`,
        description: summarize(`联系${companyName}，推进院校产教融合、园区基地、企业影视定制与海外发行合作。`),
        image: '/company/hero-brand.webp',
        type: 'website',
        canonicalPath: '/contact.html',
      };
    }

    if (pathname === '/message.html') {
      return {
        status: 200,
        title: `合作咨询 | ${shortName}`,
        description: summarize(`在线提交您的项目与合作需求，与${shortName}团队对接 AI 影视制作、实训课程或全球发行合作。`),
        image: '/company/hero-brand.webp',
        type: 'website',
        canonicalPath: '/message.html',
      };
    }

    // Service detail or legacy service alias
    const directService = services.find((svc) => svc.href === pathname);
    const aliasServiceId = legacyServiceAliases[pathname];
    const matchedService = directService || (aliasServiceId && services.find((svc) => svc.id === aliasServiceId));
    if (matchedService) {
      return {
        status: 200,
        title: `${matchedService.title} | ${shortName}`,
        description: summarize(matchedService.description || defaultDesc),
        image: '/company/hero-brand.webp',
        type: 'website',
        canonicalPath: matchedService.href || pathname,
      };
    }

    // Work detail or legacy work path
    const workMatch = /^\/(?:works|products_dt|pro_d)\/([a-zA-Z0-9_-]{1,100})\.html$/.exec(pathname);
    const workId = legacyCaseByPath[pathname] || workMatch?.[1];
    if (workId) {
      const work = snapshot.works.find((w) => w.id === workId);
      if (work) {
        return {
          status: 200,
          title: `${work.title} | ${shortName}`,
          description: summarize(work.description || `${work.title} — ${shortName}${work.type || '代表作品'}`),
          image: work.image || defaultOgImage,
          type: 'video.other',
          canonicalPath: `/works/${work.id}.html`,
        };
      }
      return {
        status: 404,
        title: `暂未找到这个作品 | ${shortName}`,
        description: defaultDesc,
        image: defaultOgImage,
        type: 'website',
        canonicalPath: pathname,
      };
    }

    // News article detail
    const newsMatch = /^\/news_dt\/([a-zA-Z0-9_-]{1,100})\.html$/.exec(pathname);
    if (newsMatch) {
      const article = snapshot.articles.find((a) => a.id === newsMatch[1]);
      if (article) {
        const firstParagraph = String(article.body || '').split(/\n\s*\n/).find((p) => p && !p.startsWith('## ')) || '';
        return {
          status: 200,
          title: `${article.title} | ${shortName}`,
          description: summarize(article.summary || firstParagraph || defaultDesc),
          image: article.cover || defaultOgImage,
          type: 'article',
          canonicalPath: `/news_dt/${article.id}.html`,
        };
      }
      return {
        status: 404,
        title: `新闻未找到 | ${shortName}`,
        description: defaultDesc,
        image: defaultOgImage,
        type: 'website',
        canonicalPath: pathname,
      };
    }

    return {
      status: 404,
      title: `页面未找到 | ${shortName}`,
      description: defaultDesc,
      image: defaultOgImage,
      type: 'website',
      canonicalPath: pathname,
    };
  }

  async function renderHtmlForRequest(templateHtml, req, overridePath) {
    let pathname = overridePath;
    if (!pathname) {
      try {
        pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
      } catch {
        pathname = '/';
      }
    }
    if (pathname === '/news-admin.html') return { status: 200, html: templateHtml };

    const origin = resolvePublicOrigin(req, env);
    const snapshot = await loadPublicSnapshot();
    const meta = resolveRouteMeta(pathname, snapshot);
    const company = snapshot.site?.company || {};
    const siteName = company.shortName || '智帆科技';
    const fullImage = absoluteMediaUrl(origin, meta.image);
    const canonicalUrl = `${origin}${meta.canonicalPath}`;

    const orgLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: company.name || '海南智帆科技有限责任公司',
      alternateName: [siteName, company.english || 'ZHIFAN TECHNOLOGY'].filter(Boolean),
      url: `${origin}/`,
      logo: `${origin}/company/logo-color.png`,
      slogan: company.vision || '让每一个有创意的人，都能用 AI 讲出自己的故事。',
      description: summarize(company.summary || meta.description, 220),
      ...(company.email ? { email: company.email } : {}),
      ...(company.phone ? { telephone: company.phone } : {}),
      ...(company.address || company.location ? { address: company.address || company.location } : {}),
    }).replaceAll('<', '\\u003c');

    let html = templateHtml
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(meta.title)}</title>`)
      .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeHtml(meta.description)}" />`)
      .replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${escapeHtml(meta.type)}" />`)
      .replace(/<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:site_name" content="${escapeHtml(siteName)}" />`)
      .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeHtml(meta.title)}" />`)
      .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeHtml(meta.description)}" />`)
      .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escapeHtml(fullImage)}" />`)
      .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`)
      .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`)
      .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${escapeHtml(fullImage)}" />`)
      .replace(/<script\s+type="application\/ld\+json"\s+id="site-org-jsonld">[\s\S]*?<\/script>/i, `<script type="application/ld+json" id="site-org-jsonld">${orgLd}</script>`);

    const extraTags = [
      `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
      `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
      ...(meta.status === 404 ? ['<meta name="robots" content="noindex" />'] : []),
    ].join('\n    ');

    html = html.replace('</head>', `    ${extraTags}\n  </head>`);
    return { status: meta.status, html };
  }

  async function buildSitemapXml(req) {
    const origin = resolvePublicOrigin(req, env);
    const snapshot = await loadPublicSnapshot();
    const entries = new Map();
    const add = (path, priority, changefreq, lastmod) => {
      if (!path || entries.has(path)) return;
      entries.set(path, { loc: `${origin}${path}`, priority, changefreq, lastmod });
    };

    add('/', '1.0', 'weekly');
    add('/services.html', '0.9', 'monthly');
    add('/platforms.html', '0.9', 'monthly');
    add('/products_1/2.html', '0.9', 'weekly');
    add('/about.html', '0.8', 'monthly');
    add('/contact.html', '0.8', 'monthly');
    add('/message.html', '0.8', 'monthly');

    const services = Array.isArray(snapshot.site?.services) ? snapshot.site.services : [];
    for (const svc of services) {
      if (svc && !svc.parentId && typeof svc.href === 'string' && svc.href.startsWith('/')) {
        add(svc.href, '0.7', 'monthly');
      }
    }

    for (const work of snapshot.works) {
      if (work?.id) {
        const mod = typeof work.updatedAt === 'string' ? work.updatedAt.slice(0, 10) : undefined;
        add(`/works/${encodeURIComponent(work.id)}.html`, '0.7', 'monthly', mod);
      }
    }

    for (const article of snapshot.articles) {
      if (article?.id) {
        const mod = typeof article.updatedAt === 'string' ? article.updatedAt.slice(0, 10) : article.date;
        add(`/news_dt/${encodeURIComponent(article.id)}.html`, '0.6', 'monthly', mod);
      }
    }

    const urlsXml = [...entries.values()].map((u) => [
      '  <url>',
      `    <loc>${escapeXml(u.loc)}</loc>`,
      ...(u.lastmod && /^\d{4}-\d{2}-\d{2}$/.test(u.lastmod) ? [`    <lastmod>${escapeXml(u.lastmod)}</lastmod>`] : []),
      `    <changefreq>${escapeXml(u.changefreq)}</changefreq>`,
      `    <priority>${escapeXml(u.priority)}</priority>`,
      '  </url>',
    ].join('\n')).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
  }

  function buildRobotsTxt(req) {
    const origin = resolvePublicOrigin(req, env);
    return [
      'User-agent: *',
      'Allow: /',
      'Disallow: /news-admin.html',
      'Disallow: /api/',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n');
  }

  function middleware(req, res, next) {
    const pathname = (req.url || '').split('?')[0];
    if (!['GET', 'HEAD'].includes(req.method || '')) {
      if (next) next();
      return;
    }
    if (pathname === '/robots.txt') {
      const txt = buildRobotsTxt(req);
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : txt);
      return;
    }
    if (pathname === '/sitemap.xml') {
      void buildSitemapXml(req)
        .then((xml) => {
          res.writeHead(200, {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(req.method === 'HEAD' ? undefined : xml);
        })
        .catch(() => {
          if (next) next();
          else { res.writeHead(500); res.end(); }
        });
      return;
    }
    if (next) next();
  }

  return { renderHtmlForRequest, buildSitemapXml, buildRobotsTxt, middleware };
}
