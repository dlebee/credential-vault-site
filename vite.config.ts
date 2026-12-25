import { defineConfig } from 'vite'

// Only the site's own files, and nothing sent anywhere. Added at build time, because the
// dev server needs inline styles and a socket. GitHub Pages can't send headers, so it is
// a <meta>, which cannot carry frame-ancestors.
const csp = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'", "font-src 'self'", "media-src 'self'",
  "base-uri 'none'", "form-action 'none'",
].join('; ')

export default defineConfig({
  base: './',
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
  build: { assetsInlineLimit: 0, modulePreload: { polyfill: false }, chunkSizeWarningLimit: 700 },
  plugins: [{
    name: 'csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' }, injectTo: 'head-prepend' },
    ],
  }],
})
