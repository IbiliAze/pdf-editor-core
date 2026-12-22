import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

/**
 * A local run finds the test database where the API finds its own settings, in `configs/.env`. Only that one value is
 * taken from the file, and a value in the shell wins, as it does in CI.
 */
const envFile = resolve(__dirname, '../../configs/.env');
const fromFile = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
if (!process.env.TEST_DATABASE_URL && fromFile.TEST_DATABASE_URL) process.env.TEST_DATABASE_URL = fromFile.TEST_DATABASE_URL;

/** The workspace packages resolve to their source, so a test never measures a stale `dist`. */
const workspaceSrc = {
  '@pdf-editor/contracts': resolve(__dirname, '../../packages/contracts/src/index.ts'),
  '@pdf-editor/tokens': resolve(__dirname, '../../packages/tokens/src/index.ts'),
};

/** Every project runs on UTC, as the container does. A project does not inherit the root `test` block. */
const env = { TZ: 'UTC' };

/**
 * One run, three projects, one coverage report. `unit` needs nothing; `integration` and `e2e` need TEST_DATABASE_URL and
 * skip themselves without it (`test/preconditions.e2e.test.ts` makes that loud in CI). They empty the tables between
 * tests, so every process has a database of its own (`test/support/database.ts`), and the number of processes is held
 * down to what one Postgres has connections for. Coverage is gated at 95 % on all four measures, as in every workspace of
 * the repository.
 */
export default defineConfig({
  resolve: { alias: workspaceSrc },
  esbuild: { target: 'es2022' },
  test: {
    globals: true,
    pool: 'forks',
    poolOptions: { forks: { maxForks: 5, minForks: 1 } },
    projects: [
      {
        resolve: { alias: workspaceSrc },
        test: {
          name: 'unit',
          env,
          globals: true,
          clearMocks: true,
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.int.test.ts'],
          environment: 'node',
        },
      },
      {
        resolve: { alias: workspaceSrc },
        test: {
          name: 'integration',
          env,
          globals: true,
          clearMocks: true,
          include: ['src/**/*.int.test.ts'],
          environment: 'node',
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
      {
        resolve: { alias: workspaceSrc },
        test: {
          name: 'e2e',
          env,
          globals: true,
          clearMocks: true,
          include: ['test/**/*.e2e.test.ts'],
          environment: 'node',
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'cobertura'],
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts', 'src/db/migrate.ts', 'src/cli/*.main.ts', 'src/cli/run-command.ts', 'src/db/migrations/**', '**/*.d.ts', '**/*.test.ts', '**/*.int.test.ts'],
      thresholds: { lines: 95, statements: 95, functions: 95, branches: 95 },
    },
  },
});
