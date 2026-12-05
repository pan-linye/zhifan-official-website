import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), {
    name: 'render-blocking-entry',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => html.replace(/<script\b([^>]*\btype="module"[^>]*)>/g, (tag, attributes: string) =>
        attributes.includes('blocking=') ? tag : `<script${attributes} blocking="render">`),
    },
  }],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
});
