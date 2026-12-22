// Writes docs/openapi.json from the built contracts. Run through `pnpm contracts:openapi`, which builds first.
// `openapi.test.ts` fails while the committed file differs from what this writes.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPENAPI_DOCUMENT_PATH, renderOpenApi } from '../dist/openapi.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
writeFileSync(join(root, OPENAPI_DOCUMENT_PATH), renderOpenApi({ version }));
console.log(`Wrote ${OPENAPI_DOCUMENT_PATH} for ${version}.`);
