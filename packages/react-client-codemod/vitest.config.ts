import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: [
      ...configDefaults.exclude,
      './dist/**',
      './src/__tests__/fixtures/**',
    ],
    globals: true,
    environment: 'node',
    css: false,
    coverage: {
      include: ['src/**/*'],
      exclude: [
        'src/__tests__/**',
        'src/**/*.d.ts',
        'src/**/*.test.*',
        'src/**/*.spec.*',
      ],
    },
  },
});
