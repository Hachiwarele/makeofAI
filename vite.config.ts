import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
  preview: {
    allowedHosts: process.env.CODEX_PREVIEW_HOST ? [process.env.CODEX_PREVIEW_HOST] : undefined,
    headers: {
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "frame-ancestors 'none'",
    },
  },
  plugins: [
    react(),
    {
      name: 'mono-dev-csp',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((request, _response, next) => {
          if (/^\/(?:index\.html)?(?:\?|$)/.test(request.url ?? '')) {
            request.url = request.url!.replace(/^\/(?:index\.html)?/, '/mono.source.html');
          }
          next();
        });
      },
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, ''),
      },
    },
    {
      name: 'mono-offline',
      apply: 'build',
      closeBundle() {
        const out = resolve('dist');
        renameSync(resolve(out, 'mono.source.html'), resolve(out, 'index.html'));
        const files = readdirSync(out, { recursive: true, withFileTypes: true })
          .filter((file) => file.isFile() && file.name !== 'sw.js')
          .map((file) => resolve(file.parentPath, file.name).slice(out.length + 1).split('\\').join('/'))
          .sort();
        const hash = createHash('sha256');
        for (const file of files) hash.update(file).update(readFileSync(resolve(out, file)));
        const worker = readFileSync('scripts/mono-worker.js', 'utf8');
        hash.update(worker);
        writeFileSync(resolve(out, 'sw.js'), worker.replace('__MONO_REVISION__', hash.digest('hex').slice(0, 16))
          .replace('/* __MONO_FILES__ */', files.map((file) => JSON.stringify(file)).join(', ')));
      },
    },
  ],
  build: {
    rolldownOptions: { input: resolve('mono.source.html') },
    target: 'es2022',
    cssTarget: 'safari16',
    chunkSizeWarningLimit: 560,
  },
});
