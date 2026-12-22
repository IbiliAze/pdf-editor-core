////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////////??

/** From the repository root, then from `apps/api`; in the container the stack mounts its secret at the first. */
export const ENV_FILE_CANDIDATES = ['configs/.env', '../../configs/.env'] as const;

/**
 * Loads `configs/.env` into `process.env` before any setting is read. A value already in the environment wins, so a
 * container's own variables still override the file. Returns the file it loaded, if any.
 */
export const loadEnvFile = (cwd: string = process.cwd()): string | undefined => {
  for (const candidate of ENV_FILE_CANDIDATES) {
    const file = resolve(cwd, candidate);
    if (!existsSync(file)) continue;
    process.loadEnvFile(file);
    return file;
  }
  return undefined;
};
