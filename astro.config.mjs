import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  site: 'https://diaszano.github.io',
  base: '/dualsense-test',
  markdown: { syntaxHighlight: false },
  security: {
    // Emitted as a <meta> tag with hashes of every script and style, so it also works on
    // GitHub Pages, which cannot set response headers. blob: is needed by Three.js GLTFLoader.
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data: blob:",
        "media-src 'self' blob:",
        "font-src 'self'",
        "connect-src 'self' data: blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
    },
  },
});
