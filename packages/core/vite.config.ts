import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    sourcemap: true,
    emptyOutDir: true,
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es'],
      fileName: () => 'index.js',
    },
    rollupOptions: {
      output: {
        preserveModules: false,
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
