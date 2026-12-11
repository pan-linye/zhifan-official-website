import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createContactHandler } from './server/contact.mjs';
import { createNewsHandler } from './server/news.mjs';
import { createSeoHelper } from './server/seo.mjs';

export default defineConfig(({ mode }) => ({
  plugins: [react(), {
    name: 'private-runtime-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        let path = req.url || '';
        try { for (let pass = 0; pass < 3; pass++) path = decodeURIComponent(path); }
        catch { res.statusCode = 400; res.end('Invalid URL'); return; }
        if (/(?:^|[\\/])\.(?:data|local)(?:[\\/]|[?#]|$)/i.test(path)) {
          res.statusCode = 404; res.end('Not found'); return;
        }
        next();
      });
    },
  }, {
    name: 'news-content',
    configureServer(server) {
      server.middlewares.use(createNewsHandler({ env: { ...loadEnv(mode, process.cwd(), ''), ...process.env } }));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createNewsHandler({ env: { ...loadEnv(mode, process.cwd(), ''), ...process.env } }));
    },
  }, {
    name: 'contact-mail',
    configureServer(server) {
      server.middlewares.use(createContactHandler({ env: { ...loadEnv(mode, process.cwd(), ''), ...process.env } }));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createContactHandler({ env: { ...loadEnv(mode, process.cwd(), ''), ...process.env } }));
    },
  }, {
    name: 'site-seo',
    configureServer(server) {
      const seo = createSeoHelper({ env: { ...loadEnv(mode, process.cwd(), ''), ...process.env } });
      server.middlewares.use(seo.middleware);
    },
    configurePreviewServer(server) {
      const seo = createSeoHelper({ env: { ...loadEnv(mode, process.cwd(), ''), ...process.env } });
      server.middlewares.use(seo.middleware);
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html, ctx) {
        if (!ctx.server || !ctx.originalUrl || ctx.path === '/news-admin.html') return html;
        const seo = createSeoHelper({ env: { ...loadEnv(mode, process.cwd(), ''), ...process.env } });
        let pathname = '/';
        try { pathname = decodeURIComponent(new URL(ctx.originalUrl, 'http://localhost').pathname); } catch { pathname = '/'; }
        if (pathname === '/news-admin.html') return html;
        const host = `127.0.0.1:${process.env.SITE_DEV_PUBLIC_PORT || '18789'}`;
        const rendered = await seo.renderHtmlForRequest(html, { url: ctx.originalUrl, headers: { host } }, pathname);
        return rendered.html;
      },
    },
  }],
  optimizeDeps: { entries: ['index.html', 'news-admin.html'] },
  server: {
    host: process.env.VITE_DEV_HOST || '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: {
      ...(process.env.CHOKIDAR_USEPOLLING === 'true' ? { usePolling: true, interval: 1000 } : {}),
      ignored: ['**/.local/**', '**/.data/**', '**/dist/**', '**/.git/**', '**/output/**'],
    },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/.data/**', '**/.local/**'] },
  },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { rolldownOptions: { input: { website: 'index.html', newsAdmin: 'news-admin.html' } } },
}));
