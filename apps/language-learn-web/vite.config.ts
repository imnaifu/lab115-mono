import { defineConfig } from 'vite';

export default defineConfig({
  // Absolute: scenes live at nested paths (/en/village), where './assets' would miss.
  base: '/',
  server: {
    // 0.0.0.0 so a phone on the same Wi-Fi can open the dev server by the Mac's IP
    host: true,
    port: 5190,
    strictPort: true,
  },
  // three.js alone is ~600 kB minified; it is its own chunk, fetched only by scene pages.
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900 },
});
