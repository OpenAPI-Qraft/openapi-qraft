import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: [
      ...configDefaults.exclude,
      './dist/**',
      './src/*/fixtures/**',
      './src/*/snapshots/**',
      './src/*/generated/**',
    ],
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
    css: false,
  },
});
