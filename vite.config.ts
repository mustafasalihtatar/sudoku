import { defineConfig, type Plugin } from 'vitest/config';

/**
 * Üretim derlemesine sıkı bir Content-Security-Policy <meta> etiketi ekler.
 * Geliştirme sunucusu HMR için satır içi stil enjekte ettiğinden yalnızca build'de.
 * Not: frame-ancestors meta ile verilemez; barındıran sunucu HTTP başlığıyla vermeli.
 */
function cspMeta(): Plugin {
  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "worker-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'csp-meta',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head' },
    ],
  };
}

export default defineConfig({
  // Göreli yollar: dist, /games/sudoku/ gibi herhangi bir alt yoldan (iframe dahil) çalışır.
  base: './',
  plugins: [cspMeta()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0, // her şey ayrı dosya; data: URI yok (sıkı CSP dostu)
    modulePreload: { polyfill: false },
  },
  worker: { format: 'es' },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000,
  },
});
