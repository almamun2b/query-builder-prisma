import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The examples import the package by name; run them against the source.
  resolve: {
    alias: { 'query-builder-prisma': '/src/index.ts' },
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
