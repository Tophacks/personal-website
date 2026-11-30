import { defineConfig, type Plugin } from 'vite';
import { renderClassic, renderJsonLd } from './src/ui/classic';

/** Production-only Content-Security-Policy (the dev server needs inline HMR scripts and a websocket, so it is not applied there). */
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob:; media-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'";

/**
 * Injects the crawlable, accessible portfolio, JSON-LD and links to the site's existing icon/fonts into
 * index.html from src/data/portfolio.ts. Runs *after* Vite's own HTML pass (order: 'post') so that
 * references to the existing site's assets (../assets/…) stay as live links instead of being copied
 * and re-hashed into this bundle.
 */
function classicContent(): Plugin {
  return {
    name: 'classic-content',
    transformIndexHtml: {
      order: 'post',
      handler: (html, ctx) => html
        .replace('<!--HEADLINKS-->', (ctx.bundle ? `<meta http-equiv="Content-Security-Policy" content="${CSP}">\n  ` : '') + '<link rel="icon" href="../assets/np-mark.svg" type="image/svg+xml">\n  <link rel="preload" href="../assets/fonts/space-grotesk-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>')
        .replace('<!--JSONLD-->', renderJsonLd())
        .replace('<!--CLASSIC-->', renderClassic()),
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [classicContent()],
  build: { outDir: '../ship', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 700, sourcemap: false },
  server: { port: 5173, fs: { allow: ['..'] } },
});
