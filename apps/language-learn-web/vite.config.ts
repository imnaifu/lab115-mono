import { defineConfig } from 'vite';

export default defineConfig({
  // Absolute: scenes live at nested paths (/en/village), where './assets' would miss.
  base: '/',
  server: {
    // 0.0.0.0 so a phone on the same Wi-Fi can open the dev server by the Mac's IP
    host: true,
    port: 5190,
    strictPort: true,
    // lingo's API (server/, `npm run dev` there): on the live site Traefik sends /api to it.
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  // three.js alone is ~600 kB minified; it is its own chunk, fetched only by scene pages.
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900 },
});
