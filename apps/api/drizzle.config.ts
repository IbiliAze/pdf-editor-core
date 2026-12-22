import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Config } from 'drizzle-kit';

// The same file the API reads; a value in the shell wins.
const envFile = resolve(__dirname, '../../configs/.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default {
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  strict: true,
  verbose: true,
} satisfies Config;
