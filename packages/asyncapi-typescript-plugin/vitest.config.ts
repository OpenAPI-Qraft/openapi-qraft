import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: ['./dist/**'],
    // Keep generous timeouts for shared 2-vCPU CI runners where Turbo runs package test
    // suites in parallel.
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
