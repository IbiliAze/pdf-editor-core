import { execFileSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = new URL('../dist/', import.meta.url);

// A clean build must also discard incremental state, or tsc can skip emit.
rmSync(dist, { recursive: true, force: true });
rmSync(new URL('../tsconfig.build.tsbuildinfo', import.meta.url), { force: true });
execFileSync('pnpm', ['exec', 'tsc', '-p', 'tsconfig.build.json'], { cwd: root, stdio: 'inherit' });

// The container migrates itself on start, from dist/db/migrations.
cpSync(new URL('../src/db/migrations', import.meta.url), new URL('db/migrations', dist), { recursive: true });
