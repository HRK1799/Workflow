import { defineConfig } from 'vite';

export default defineConfig({
  // The site is served at the root of readquranmajid.com (PAGES_BASE from the deploy workflow); local runs stay at /.
  base: process.env.PAGES_BASE || '/',
  // Top-level await needs an ES2022 target. Two pages: the app, and the wallpaper renderer for the nightly image.
  build: { target: 'es2022', rollupOptions: { input: { main: 'index.html', wallpaper: 'wallpaper.html', card: 'card.html', mufti: 'mufti.html', privacy: 'privacy.html', masjid: 'masjid.html', masjidDesk: 'masjid-desk.html' } } },
  server: { host: 'localhost' },
});
