// Drops the database an end-to-end run uses and makes it again, so that every run starts with no accounts. Then run the
// API's migrations on it (`pnpm db:migrate` with the same DATABASE_URL).
//
//   node reset-db.mjs
//
// Reads DATABASE_URL, which is the local pdf_editor_verify when it is not given. It refuses any database whose name does
// not end in `_verify`: this drops what it is pointed at.
import { connect, DATABASE_URL, nameOf } from './db.mjs';

const name = nameOf(DATABASE_URL);
if (!/^[a-z0-9_]+_verify$/.test(name)) {
  console.error(`${name} is not a database to throw away. Give one whose name ends in _verify.`);
  process.exit(2);
}

const server = new URL(DATABASE_URL);
server.pathname = '/postgres';
const client = await connect(server.href);
await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
await client.query(`CREATE DATABASE "${name}"`);
await client.end();
console.log(`${name} is empty`);
