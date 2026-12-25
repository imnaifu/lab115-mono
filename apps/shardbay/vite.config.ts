import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // host: a phone on the same network can open the dev page.
  server: { host: true, port: 5191, strictPort: true, proxy: { '/api': process.env.API_URL ?? 'http://127.0.0.1:8797' } },
});
