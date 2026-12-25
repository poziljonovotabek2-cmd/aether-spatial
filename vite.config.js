import { defineConfig } from 'vite';

// index.html also runs from a plain static server through its CDN import map.
// Vite drops the map, resolves the same imports from npm and serves fonts locally.
export default defineConfig({
  base: './', // relative URLs, so dist/ also works from a sub-path
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: { output: { manualChunks: { three: ['three'], gsap: ['gsap'] } } },
  },
  plugins: [
    {
      name: 'local-assets',
      enforce: 'pre',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html.replace(/<script type="importmap">[\s\S]*?<\/script>/, ''),
      },
      transform(code, id) {
        if (!id.split('?')[0].endsWith('.css')) return;
        return code.replace(
          /https:\/\/cdn\.jsdelivr\.net\/npm\/@fontsource\/(orbitron|ibm-plex-mono)@5\/files\/[^)"']+/g,
          '/assets/$1.woff2',
        );
      },
    },
  ],
});
