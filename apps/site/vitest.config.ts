import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** The workspace packages resolve to their source, so a test never measures a stale `dist`. Next reads the built ones. */
const workspaceSrc = {
  '@pdf-editor/contracts': resolve(__dirname, '../../packages/contracts/src/index.ts'),
  '@pdf-editor/tokens': resolve(__dirname, '../../packages/tokens/src/index.ts'),
};

export default defineConfig({
  plugins: [react()],
  resolve: { alias: workspaceSrc },
  test: {
    globals: true,
    environment: 'jsdom',
    env: { TZ: 'UTC' },
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'app/**/*.test.{ts,tsx}'],
    // No stylesheet is read, and a CSS module's class keeps its own name, so that a test can ask for it.
    css: { modules: { classNameStrategy: 'non-scoped' } },
    // Gated at 95 % on all four measures, as in every workspace of the repository.
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'cobertura'],
      include: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
      exclude: ['**/*.d.ts', '**/*.test.{ts,tsx}', 'src/test/**'],
      thresholds: { lines: 95, statements: 95, functions: 95, branches: 95 },
    },
  },
});
