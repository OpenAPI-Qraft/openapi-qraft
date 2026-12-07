import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: ['./dist/**'],
    // Keep generous timeouts for shared 2-vCPU CI runners where Turbo runs package test
    // suites in parallel and cold dynamic imports + codegen in beforeAll can exceed 10s.
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
