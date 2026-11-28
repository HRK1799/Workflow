import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages serves the site under /Workflow/ (set by the deploy workflow); local runs stay at /.
  base: process.env.PAGES_BASE || '/',
  // Top-level await in src/main.js needs an ES2022 target.
  build: { target: 'es2022' },
  server: { host: 'localhost' },
});
