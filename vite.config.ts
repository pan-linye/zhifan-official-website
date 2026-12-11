import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createContactHandler } from './server/contact.mjs';
import { createNewsHandler } from './server/news.mjs';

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
    name: 'render-blocking-entry',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => html.replace(/<script\b([^>]*\btype="module"[^>]*)>/g, (tag, attributes: string) =>
        attributes.includes('blocking=') ? tag : `<script${attributes} blocking="render">`),
    },
  }],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, fs: { deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/.data/**', '**/.local/**'] } },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { rolldownOptions: { input: { website: 'index.html', newsAdmin: 'news-admin.html' } } },
}));
