import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    // 0.0.0.0 so a phone on the same Wi-Fi can open the dev server by the Mac's IP
    host: true,
    port: 5190,
    strictPort: true,
  },
  // three.js alone is ~600 kB minified; one bundle is fine for a single-page game.
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900 },
});
