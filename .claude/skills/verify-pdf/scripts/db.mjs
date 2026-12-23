// The connection the skill's scripts share. `pg` is the API's dependency, so it is found from there.
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../../../apps/api/package.json', import.meta.url));
const { Client } = require('pg');

const SERVER = 'postgres://pdf_editor:pdf_editor@localhost:5438';

/** A database of its own, because `reset-db.mjs` drops it. */
export const DATABASE_URL = process.env.DATABASE_URL ?? `${SERVER}/pdf_editor_verify`;

export const nameOf = url => new URL(url).pathname.slice(1);

export const connect = async (url = DATABASE_URL) => {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
};
