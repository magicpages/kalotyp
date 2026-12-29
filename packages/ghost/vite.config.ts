import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const license = readFileSync(resolve(__dirname, '../../LICENSE'), 'utf8');
// People upload the two files on their own, without the package's LICENSE.
const banner = `/*!\nKalotyp, https://github.com/magicpages/kalotyp\n\n${license}*/`;

const aliasToSource = {
  '@magicpages/kalotyp-core': resolve(__dirname, '../core/src/index.ts'),
  '@magicpages/kalotyp-ui/styles.css': resolve(__dirname, '../ui/src/styles/index.css'),
  '@magicpages/kalotyp-ui': resolve(__dirname, '../ui/src/index.ts'),
};

export default defineConfig({
  plugins: [
    {
      // `postBanner` only reaches the JS.
      name: 'css-licence',
      enforce: 'post',
      generateBundle: {
        order: 'post',
        handler(_options, bundle) {
          for (const file of Object.values(bundle)) {
            if (file.type === 'asset' && file.fileName.endsWith('.css')) {
              file.source = `${banner}\n${file.source}`;
            }
          }
        },
      },
    },
  ],
  resolve: {
    alias: aliasToSource,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    emptyOutDir: true,
    cssCodeSplit: false,
    minify: 'oxc',
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      // ES module (not UMD): every host loads the bundle via dynamic `import()`
      // and reads `window.pintura` from the `installGlobal` side effect, so no
      // UMD global is needed.
      formats: ['es'],
      fileName: () => 'kalotyp.js',
    },
    // Vite 8 runs on Rolldown; use its native `rolldownOptions` rather than the
    // `rollupOptions` compatibility alias.
    rolldownOptions: {
      external: [],
      output: {
        // `build.minify` (above) minifies the CSS but, for an ES lib build in
        // this rolldown-vite, does NOT whitespace-minify the JS — the output is
        // only identifier-renamed, leaving ~100 KB of raw whitespace. The
        // Rolldown-native `output.minify` forces a full JS minify. Don't remove
        // it: the gzip diff is small but the raw/parse cost is not.
        minify: true,
        postBanner: banner,
        assetFileNames: (asset) => (asset.name === 'style.css' ? 'kalotyp.css' : '[name][extname]'),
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
