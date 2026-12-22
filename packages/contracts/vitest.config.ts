import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Gated at 95 % on all four measures, as in every workspace of the repository.
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'cobertura'],
      include: ['src/**/*.ts'],
      exclude: ['**/*.d.ts', '**/*.test.ts'],
      thresholds: { lines: 95, statements: 95, functions: 95, branches: 95 },
    },
  },
});
