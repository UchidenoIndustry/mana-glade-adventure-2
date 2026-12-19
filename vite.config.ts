import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5174,
    headers: {
      'Cache-Control': 'no-store',
    },
  },
});
