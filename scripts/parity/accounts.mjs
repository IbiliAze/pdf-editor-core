#!/usr/bin/env node
// The rehearsal of the account move (PLAN-megalife-structure.md, phase 2). People sign up with 0.x; `pnpm
// accounts:import` copies them; and then each does with 1.0.0 what they could still do before: use the session they
// had, their password, and the links already in their inbox.
//
//   node scripts/parity/accounts.mjs seed  --base OLD --origin URL --mail-log FILE --state FILE
//   node scripts/parity/accounts.mjs check --base NEW --origin URL --state FILE
//
// Everybody in it is made up, and --state holds their passwords and tokens: keep it in .data, which git ignores.

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const [step, ...rest] = process.argv.slice(2);
const args = Object.fromEntries(rest.reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []));
if (!['seed', 'check'].includes(step) || !args.base || !args.origin || !args.state || (step === 'seed' && !args['mail-log'])) {
  console.error('usage: accounts.mjs (seed --mail-log FILE | check) --base URL --origin URL --state FILE');
  process.exit(2);
}

let visitors = 0;
const call = async (method, path, { cookie, body } = {}) => {
  visitors += 1;
  const response = await fetch(`${args.base}/api/${path}`, {
    method,
    headers: { 'x-forwarded-for': `198.51.101.${visitors}`, origin: args.origin, ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: body && JSON.stringify(body),
  });
  const set = response.headers.getSetCookie().map((line) => /^em_session=([^;]+)/.exec(line)?.[0]).find(Boolean);
  return { status: response.status, body: await response.json(), cookie: set };
};
const post = (path, body, cookie) => call('POST', path, { body, cookie });
const get = (path, cookie) => call('GET', path, { cookie });
const PASSWORD = 'correct horse battery';
const is = async (what, work) => {
  await work();
  console.log(`ok  ${what}`);
};

if (step === 'seed') {
  const lastToken = (to) => {
    const mails = readFileSync(args['mail-log'], 'utf8').split('[mail] ').filter((part) => part.toLowerCase().startsWith(`to=${to} `));
    return decodeURIComponent(/token=([^\s&]+)/.exec(mails.at(-1))[1]);
  };
  const signUp = async (email, extra = {}) => (await post('auth/signup', { email, password: PASSWORD, ...extra })).cookie;
  const confirmed = async (email, extra) => {
    const cookie = await signUp(email, extra);
    assert.equal((await post('auth/verify', { token: lastToken(email.toLowerCase()) })).status, 200);
    return cookie;
  };

  const ada = await confirmed('Ada@Example.com', { marketingOptIn: true, source: 'utm_source=rehearsal' });
  for (const [filename, pageCount, byteSize] of [['first.pdf', 3, 1234], ['второй – 2.pdf', 1, 5_000_000_000]]) {
    assert.equal((await post('downloads', { filename, pageCount, byteSize }, ada)).status, 201);
  }
  const phone = (await post('auth/login', { email: 'ada@example.com', password: PASSWORD })).cookie;
  const bob = await signUp('bob@example.com');
  const bobsLink = lastToken('bob@example.com');
  // 0.x keeps a source as it is sent, and a NUL in one would stop the whole import.
  await confirmed('cat@example.com', { marketingOptIn: true, source: 'a\u0000b' });
  await post('auth/forgot-password', { email: 'cat@example.com' });
  const catsLink = lastToken('cat@example.com');
  const dan = await confirmed('dan@example.com');
  assert.equal((await post('auth/delete-account', { password: PASSWORD }, dan)).status, 200);
  const eve = await confirmed('eve@example.com');
  assert.equal((await post('auth/logout', undefined, eve)).status, 200);

  const [me, bobIs, downloads] = [(await get('auth/me', ada)).body, (await get('auth/me', bob)).body, (await get('downloads', ada)).body.downloads];
  writeFileSync(args.state, JSON.stringify({ ada, phone, bob, eve, bobsLink, catsLink, me, bobIs, downloads }));
  console.log('5 people signed up with 0.x, and one of them left again');
} else {
  const was = JSON.parse(readFileSync(args.state, 'utf8'));
  const withoutId = (rows) => rows.map(({ id: _id, ...row }) => row);

  await is('somebody signed in on two devices still is, and is told the same about themselves, their address in small letters', async () => {
    assert.equal(was.me.user.email, 'Ada@Example.com');
    const me = { user: { ...was.me.user, email: 'ada@example.com' } };
    for (const cookie of [was.ada, was.phone]) assert.deepEqual((await get('auth/me', cookie)).body, me);
  });
  await is('their downloads are there, in the same order, with the same times', async () => {
    const { downloads } = (await get('downloads', was.ada)).body;
    assert.equal(downloads.length, 2);
    assert.deepEqual(withoutId(downloads), withoutId(was.downloads));
  });
  await is('their password signs them in, and another does not', async () => {
    assert.equal((await post('auth/login', { email: 'ADA@example.com', password: PASSWORD })).status, 200);
    assert.equal((await post('auth/login', { email: 'ada@example.com', password: 'not the password' })).status, 401);
  });
  await is('somebody who never confirmed keeps their session, and the link in their inbox confirms them', async () => {
    assert.equal(was.bobIs.user.verified, false);
    assert.deepEqual((await get('auth/me', was.bob)).body, was.bobIs);
    assert.equal((await post('downloads', { filename: 'a.pdf' }, was.bob)).status, 403);
    assert.equal((await post('auth/verify', { token: was.bobsLink })).body.user.verified, true);
    assert.equal((await post('downloads', { filename: 'a.pdf' }, was.bob)).status, 201);
    assert.equal((await post('auth/verify', { token: was.bobsLink })).status, 400);
  });
  await is('a link to choose a new password works once', async () => {
    const answer = await post('auth/reset-password', { token: was.catsLink, password: 'a brand new password' });
    assert.deepEqual([answer.status, answer.body.user.email, answer.body.user.marketingOptIn], [200, 'cat@example.com', true]);
    assert.equal((await post('auth/login', { email: 'cat@example.com', password: PASSWORD })).status, 401);
    assert.equal((await post('auth/reset-password', { token: was.catsLink, password: 'another password' })).status, 400);
  });
  await is('somebody who deleted their account has none', async () => {
    assert.equal((await post('auth/login', { email: 'dan@example.com', password: PASSWORD })).status, 401);
  });
  await is('a session that was signed out stays signed out', async () => {
    assert.equal((await get('auth/me', was.eve)).status, 401);
    assert.equal((await post('auth/login', { email: 'eve@example.com', password: PASSWORD })).status, 200);
  });
}
