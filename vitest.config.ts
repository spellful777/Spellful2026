import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { contentPlugin } from './export-plugins/content-plugin';
import { existsSync } from 'node:fs';
import path from 'path';

const contentRuntimeFixture: string = path.resolve(__dirname, './src/test/content-runtime-module.ts');
const contentRuntimeStub: string = path.resolve(__dirname, './src/test/content-runtime-stub.ts');
const contentRuntimeAlias: string = existsSync(contentRuntimeFixture) ? contentRuntimeFixture : contentRuntimeStub;

export default defineConfig({
  plugins: [react(), contentPlugin()],
  test: {
    environment: 'jsdom',
    globals: true,
    // These files use node:test. Run them with the Node runner in test:all.
    exclude: [...configDefaults.exclude, 'qa/peers/**', 'scripts/app-store-select-build.test.mjs',
      'scripts/app-store-status.test.mjs', 'scripts/ios-release-manifest.test.mjs',
      'scripts/database-tls-preflight.test.mjs'],
    setupFiles: './src/test/setup.ts',
    // Use forks pool to isolate memory per test file (prevents OOM)
    pool: 'forks',
    maxWorkers: 4,
    isolate: true,
    // Limit concurrent tests within each file
    maxConcurrency: 5,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'src/test/',
        '*.config.js',
        '*.config.ts',
      ],
    },
  },
  resolve: {
    alias: {
      'virtual:format-overrides': path.resolve(__dirname, './src/test/format-overrides-module.ts'),
      'virtual:content-runtime': contentRuntimeAlias,
      '@airo/content': path.resolve(__dirname, './src/lib/content/index.ts'),
      '@': path.resolve(__dirname, './src'),
      '@/components': path.resolve(__dirname, './src/components'),
      '@/lib': path.resolve(__dirname, './src/lib'),
      '@/api': path.resolve(__dirname, './src/server/api'),
      '@/db': path.resolve(__dirname, './src/server/db'),
      '@/layouts': path.resolve(__dirname, './src/layouts'),
      '@/patterns': path.resolve(__dirname, './src/patterns'),
      '@/pages': path.resolve(__dirname, './src/pages'),
      '@/hooks': path.resolve(__dirname, './src/hooks'),
      '@/styles': path.resolve(__dirname, './src/styles'),
    },
  },
});
