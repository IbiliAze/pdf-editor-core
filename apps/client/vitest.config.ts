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
    env: { TZ: 'UTC' },
    setupFiles: ['src/test/setup.ts'],
    // Most tests are of rules and files and need no page, which takes longer to set up than they take to run. One in a
    // `.ts` file that does need it says so at its top.
    projects: [
      { extends: true, test: { name: 'logic', environment: 'node', include: ['src/**/*.test.ts'] } },
      { extends: true, test: { name: 'page', environment: 'jsdom', include: ['src/**/*.test.tsx', 'app/**/*.test.tsx'] } },
    ],
    css: false,
    // Its ES modules import JSON in a way that only a bundler takes.
    server: { deps: { inline: ['@cantoo/pdf-lib'] } },
    // A test that drives a whole page takes a second here and several on a busy build runner.
    testTimeout: 20_000,
    // Gated at 95 % on all four measures, as in every workspace of the repository.
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'cobertura'],
      include: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
      exclude: [
        '**/*.d.ts',
        '**/*.test.{ts,tsx}',
        'src/test/**',
        // The old look, moved here as it was so that the engine could be checked under it. Phase 4 of the rebuild writes
        // it anew, with its tests, and takes these three lines out (docs/plans/PLAN-megalife-structure-STATUS.md).
        'src/modules/*/presentation/**',
        'src/components/**',
        'app/**',
      ],
      thresholds: { lines: 95, statements: 95, functions: 95, branches: 95 },
    },
  },
});
