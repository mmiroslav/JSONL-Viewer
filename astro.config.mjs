import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://jsonlviewer.app',
  output: 'static',
  build: { format: 'file' },
  trailingSlash: 'never'
});
