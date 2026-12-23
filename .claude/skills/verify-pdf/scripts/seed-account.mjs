// Writes a confirmed account and a live session straight into the API's database, so that an end-to-end run needs no email
// and spends none of the limit on signing in.
//
//   node seed-account.mjs [email]
//
// Prints { email, password, cookie: { name, value } } as JSON. Reads DATABASE_URL (see db.mjs), whose migrations must have
// run.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { connect } from './db.mjs';

const require = createRequire(new URL('../../../../apps/api/package.json', import.meta.url));
const bcrypt = require('bcryptjs');

const DAY_MS = 24 * 60 * 60 * 1000;
const [email = 'verify@example.com'] = process.argv.slice(2);
const password = 'verify-pdf password';
const now = new Date();

const client = await connect();
const { rows } = await client.query(
  `INSERT INTO users (id, email, password_hash, verified_at, created_at) VALUES ($1, $2, $3, $4, $4)
   ON CONFLICT (email) DO UPDATE SET password_hash = excluded.password_hash, verified_at = coalesce(users.verified_at, excluded.verified_at)
   RETURNING id`,
  [randomUUID(), email, bcrypt.hashSync(password, 10), now],
);

// As the API does it: the cookie has the secret, and the table its SHA-256.
const secret = randomBytes(32).toString('base64url');
await client.query('INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at) VALUES ($1, $2, $3, $4, $5)', [
  randomUUID(),
  rows[0].id,
  createHash('sha256').update(secret).digest('hex'),
  now,
  new Date(now.getTime() + DAY_MS),
]);
await client.end();

console.log(JSON.stringify({ email, password, cookie: { name: 'em_session', value: secret } }));
