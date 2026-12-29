import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  resolve: {
    alias: {
      '@magicpages/kalotyp-core': resolve(__dirname, '../core/src/index.ts'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es'],
      fileName: () => 'index.js',
    },
    rollupOptions: {
      output: {
        assetFileNames: (asset) => (asset.name === 'style.css' ? 'styles.css' : '[name][extname]'),
      },
    },
  },
  test: {
    environment: 'jsdom',
    // Node 25+ has its own `localStorage`, which hides the one from jsdom.
    execArgv: ['--no-experimental-webstorage'],
    globals: false,
    include: ['src/**/*.test.ts'],
  },
});
