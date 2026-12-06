import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const appVersion = `v${pkg.version}`;
const appBuildDt = new Date().toISOString();

function swmVersionStamp() {
  return {
    name: 'swm-version-stamp',
    transformIndexHtml(html) {
      return html.replaceAll('%APP_VERSION%', appVersion);
    },
    configureServer(server) {
      server.middlewares.use('/USER_GUIDE.pdf', (_req, res, next) => {
        const pdfPath = resolve('doc/USER_GUIDE.pdf');
        if (!existsSync(pdfPath)) return next();
        res.setHeader('Content-Type', 'application/pdf');
        res.end(readFileSync(pdfPath));
      });
    },
    closeBundle() {
      const swPath = resolve('dist/sw.js');
      if (existsSync(swPath)) {
        const swContent = readFileSync(swPath, 'utf8').replace(/swm-v\d+\.\d+\.\d+/g, `swm-${appVersion}`);
        writeFileSync(swPath, swContent, 'utf8');
      }
      const guidePdf = resolve('doc/USER_GUIDE.pdf');
      if (existsSync(guidePdf)) {
        copyFileSync(guidePdf, resolve('dist/USER_GUIDE.pdf'));
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [tailwindcss(), swmVersionStamp()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_DT__: JSON.stringify(appBuildDt),
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    include: ['tests/**/*.test.js'],
  },
});
