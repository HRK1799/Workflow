import { defineConfig } from 'vite';

// Top-level await in src/main.js needs an ES2022 target.
export default defineConfig({
  build: { target: 'es2022' },
  server: { host: 'localhost' },
});
