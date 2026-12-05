// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://moosecodes.net',
  output: 'static',
  trailingSlash: 'ignore',
  build: {
    // No inline <style> or <script>: the CSP allows only same-origin files.
    inlineStylesheets: 'never',
    assets: 'assets',
  },
  devToolbar: { enabled: false },
  vite: {
    build: { assetsInlineLimit: 0 },
  },
});
