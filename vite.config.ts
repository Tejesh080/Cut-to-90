import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (/cut-to-90/), a custom domain, or inside a Play Store TWA.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2020', assetsInlineLimit: 0 },
  test: { environment: 'node' },
});
