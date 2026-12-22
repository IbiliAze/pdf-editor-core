#!/usr/bin/env node
// The API corpus (PLAN-megalife-structure.md, phase 0): one scripted run of every account route, recorded as
// normalised answers. A tab left open over the release talks to the new API with the old editor, so paths, statuses,
// bodies, cookies and limits must stay; compare-json.mjs is the check.
//
//   node scripts/parity/api.mjs --base http://localhost:5291 --origin http://localhost:5290 \
//     --mail-log .data/old-api.log --out .data/baseline/api.json [--again COMMAND]
//
// The API must have just started, on an empty database, because its limits count. Mails are read from --mail-log (both
// APIs print them when MAIL_TRANSPORT is json) or, with --mailpit URL, from Mailpit. 1.0.0 sends one account the same
// email at most every two minutes: --again is a shell command that makes it forget the last one.
//
// Normalising: a secret becomes <secret>, a link's token <token>, a time <time> or <iso> by the way it is written,
// and an id <id:n>, numbered by first appearance, whether it is a number (0.x) or a uuid (1.0.0). Each group of requests comes from an address of its own, so one
// group's requests never count against another's limit.

import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []),
);
const { base, origin, out } = args;
if (!base || !origin || !out || (!args['mail-log'] && !args.mailpit)) {
  console.error('usage: api.mjs --base URL --origin URL --out FILE (--mail-log FILE | --mailpit URL) [--again COMMAND]');
  process.exit(2);
}

const records = [];
const ids = new Map();
const normal = (value, key = '') => {
  if (Array.isArray(value)) return value.map((item) => normal(item));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normal(v, k)]));
  if (key === 'id' && (typeof value === 'number' || /^[0-9a-f-]{36}$/.test(value))) return `<id:${ids.has(value) ? ids.get(value) : ids.set(value, ids.size + 1).get(value)}>`;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return '<time>';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value)) return '<iso>';
  return value;
};
const cookieLine = (line) => {
  const [pair, ...rest] = line.split('; ');
  const [name, value] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
  return [`${name}=${value ? '<secret>' : ''}`, ...rest.map((part) => part.replace(/^Expires=(?!Thu, 01 Jan 1970).*/, 'Expires=<date>')).sort()].join('; ');
};

/** One visitor: an address, and the cookie the API last gave them. */
class Visitor {
  constructor(address, cookie = null) {
    this.address = address;
    this.cookie = cookie;
  }

  async send(name, method, path, body, { headers = {}, raw } = {}) {
    const response = await fetch(base + path, {
      method,
      redirect: 'manual',
      headers: {
        'x-forwarded-for': this.address,
        'user-agent': 'parity/1',
        ...(method === 'GET' ? {} : { origin }),
        ...(body === undefined && raw === undefined ? {} : { 'content-type': 'application/json' }),
        ...(this.cookie ? { cookie: `em_session=${this.cookie}` } : {}),
        ...headers,
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const text = await response.text();
    let answer;
    try {
      answer = JSON.parse(text);
    } catch {
      answer = text;
    }
    const cookies = response.headers.getSetCookie();
    for (const line of cookies) {
      const value = /^em_session=([^;]*)/.exec(line)?.[1];
      if (value !== undefined) this.cookie = value || null;
    }
    const kept = {};
    for (const key of ['content-type', 'x-ratelimit-limit', 'x-ratelimit-remaining', 'cache-control', 'location']) {
      if (response.headers.has(key)) kept[key] = response.headers.get(key);
    }
    if (response.headers.has('retry-after')) kept['retry-after'] = '<seconds>';
    records.push({ name, request: `${method} ${path}`, status: response.status, headers: kept, cookies: cookies.map(cookieLine), body: normal(answer) });
    return answer;
  }

  get(name, path, options) {
    return this.send(name, 'GET', path, undefined, options);
  }

  post(name, path, body, options) {
    return this.send(name, 'POST', path, body, options);
  }
}

/** Every mail sent to an address, oldest first: its subject, its text and the token in its link. */
async function mails(to) {
  if (args.mailpit) {
    const { messages } = await (await fetch(`${args.mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=50`)).json();
    const full = await Promise.all(messages.reverse().map(async (m) => (await fetch(`${args.mailpit}/api/v1/message/${m.ID}`)).json()));
    return full.map((m) => ({ subject: m.Subject, text: m.Text.replace(/\s+/g, ' ').trim() }));
  }
  const log = readFileSync(args['mail-log'], 'utf8');
  return log.split('[mail] ').slice(1).filter((part) => part.startsWith(`to=${to} `)).map((part) => {
    const [, subject, text] = /^to=\S+ subject="([^"]*)" ([\s\S]*)$/.exec(part);
    return { subject, text: text.split(/\n(?:\{|\[Nest\])/)[0].replace(/\s+/g, ' ').trim() };
  });
}
const tokenIn = (mail) => decodeURIComponent(/token=([^\s&]+)/.exec(mail.text)[1]);
/** Waits for the nth mail, because a mail may leave after the answer did. */
async function mail(to, n) {
  for (let i = 0; i < 40; i += 1) {
    const all = await mails(to);
    if (all.length >= n) return all[n - 1];
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`mail ${n} to ${to} never came`);
}

const forgetLastEmail = () => args.again && execSync(args.again, { stdio: ['ignore', 'ignore', 'inherit'] });

const PASSWORD = 'correct horse battery';
const [ADA, BOB] = ['ada@example.com', 'bob@example.com'];

// Nobody is signed in.
const nobody = new Visitor('198.51.100.1');
await nobody.get('health', '/api/health');
await nobody.get('me, nobody', '/api/auth/me');
await nobody.get('downloads, nobody', '/api/downloads');
await nobody.post('record a download, nobody', '/api/downloads', { filename: 'a.pdf', pageCount: 1, byteSize: 10 });
await nobody.post('preferences, nobody', '/api/auth/preferences', { marketingOptIn: true });
await nobody.post('resend, nobody', '/api/auth/resend-verification');
await nobody.post('delete, nobody', '/api/auth/delete-account', { password: PASSWORD });
await nobody.post('logout, nobody', '/api/auth/logout');
await nobody.get('a route that is not there', '/api/nothing');
await nobody.get('a session that is not real', '/api/auth/me', { headers: { cookie: 'em_session=made-up' } });

// Requests from elsewhere, and requests that are not what they should be.
await nobody.post('login from another site', '/api/auth/login', { email: ADA, password: PASSWORD }, { headers: { origin: 'https://evil.example' } });
await nobody.post('login, not JSON', '/api/auth/login', undefined, { raw: '{"email":' });
await nobody.post('login, too large', '/api/auth/login', undefined, { raw: JSON.stringify({ email: ADA, password: 'x'.repeat(70_000) }) });
await nobody.post('login, no body', '/api/auth/login');

// Ada signs up, confirms and downloads.
const ada = new Visitor('198.51.100.2');
await ada.post('sign up, not an email', '/api/auth/signup', { email: 'ada', password: PASSWORD });
await ada.post('sign up, short password', '/api/auth/signup', { email: ADA, password: 'short' });
await ada.post('sign up', '/api/auth/signup', { email: ADA, password: PASSWORD, source: 'utm_source=test' });
await ada.get('me, not confirmed', '/api/auth/me');
await ada.post('record a download, not confirmed', '/api/downloads', { filename: 'a.pdf', pageCount: 1, byteSize: 10 });
await ada.get('downloads, not confirmed', '/api/downloads');
// By address, because 1.0.0 has signed nobody in yet. 0.x reads the session and not the body.
forgetLastEmail();
await ada.post('resend', '/api/auth/resend-verification', { email: ADA });
const second = tokenIn(await mail(ADA, 2));
await ada.post('verify, the older link', '/api/auth/verify', { token: tokenIn(await mail(ADA, 1)) });
await ada.post('verify, too short to be a token', '/api/auth/verify', { token: 'short' });
await ada.post('verify, made up', '/api/auth/verify', { token: 'x'.repeat(43) });
const elsewhere = new Visitor('198.51.100.3');
await elsewhere.post('verify, on another device', '/api/auth/verify', { token: second });
await elsewhere.get('me, on that device', '/api/auth/me');
await elsewhere.post('verify, the same link again', '/api/auth/verify', { token: second });
await ada.post('login, confirmed', '/api/auth/login', { email: ADA, password: PASSWORD });
await ada.get('me, confirmed', '/api/auth/me');
await ada.post('resend, already confirmed', '/api/auth/resend-verification');
await ada.post('record a download', '/api/downloads', { filename: 'first.pdf', pageCount: 3, byteSize: 1234 });
await ada.post('record a download, no counts', '/api/downloads', { filename: 'второй – 2.pdf' });
await ada.post('record a download, no name', '/api/downloads', { pageCount: 3 });
await ada.post('record a download, a page count that is not one', '/api/downloads', { filename: 'a.pdf', pageCount: -1 });
await ada.get('downloads', '/api/downloads');
for (const limit of ['1', '0', 'abc', '999', '1.9']) await ada.get(`downloads, limit ${limit}`, `/api/downloads?limit=${limit}`);
await ada.post('preferences, yes', '/api/auth/preferences', { marketingOptIn: true });
await ada.post('preferences, not a yes or no', '/api/auth/preferences', { marketingOptIn: 'yes' });
await ada.post('preferences, no', '/api/auth/preferences', { marketingOptIn: false });

// Bob is somebody else.
const bob = new Visitor('198.51.100.4');
await bob.post('sign up with news', '/api/auth/signup', { email: BOB, password: PASSWORD, marketingOptIn: true });
await bob.post('verify', '/api/auth/verify', { token: tokenIn(await mail(BOB, 1)) });
await bob.get('downloads, somebody else', '/api/downloads');
await bob.post('sign up with an address that is taken', '/api/auth/signup', { email: ADA.toUpperCase(), password: PASSWORD });

// Signing in and out.
const back = new Visitor('198.51.100.5');
await back.post('login, wrong password', '/api/auth/login', { email: ADA, password: 'not the password' });
await back.post('login, an address nobody has', '/api/auth/login', { email: 'nobody@example.com', password: PASSWORD });
await back.post('login, short password', '/api/auth/login', { email: ADA, password: 'short' });
await back.post('login, other capitals', '/api/auth/login', { email: 'Ada@Example.com', password: PASSWORD });
await back.post('logout', '/api/auth/logout');
await back.get('me, after logout', '/api/auth/me');

// A forgotten password.
const lost = new Visitor('198.51.100.6');
await lost.post('forgot, not an email', '/api/auth/forgot-password', { email: 'ada' });
await lost.post('forgot, an address nobody has', '/api/auth/forgot-password', { email: 'nobody@example.com' });
await lost.post('forgot', '/api/auth/forgot-password', { email: ADA });
await lost.post('forgot, one too many', '/api/auth/forgot-password', { email: ADA });
let resetMail;
for (let i = 0; i < 40 && !resetMail; i += 1) {
  if (i) await new Promise((r) => setTimeout(r, 100));
  resetMail = (await mails(ADA)).findLast((m) => /reset/i.test(m.subject));
}
const reset = tokenIn(resetMail);
await lost.post('reset, short password', '/api/auth/reset-password', { token: reset, password: 'short' });
await lost.post('reset, made up', '/api/auth/reset-password', { token: 'x'.repeat(43), password: 'a brand new password' });
await lost.post('reset', '/api/auth/reset-password', { token: reset, password: 'a brand new password' });
await lost.get('me, after a reset', '/api/auth/me');
await lost.post('reset, the same link again', '/api/auth/reset-password', { token: reset, password: 'another password' });
await ada.get('me, a session from before the reset', '/api/auth/me');
await lost.post('login, the old password', '/api/auth/login', { email: ADA, password: PASSWORD });

// The end of an account.
await lost.post('delete, wrong password', '/api/auth/delete-account', { password: PASSWORD });
await lost.post('delete, no password', '/api/auth/delete-account', {});
await lost.post('delete', '/api/auth/delete-account', { password: 'a brand new password' });
await lost.get('me, deleted', '/api/auth/me');
await lost.post('login, deleted', '/api/auth/login', { email: ADA, password: 'a brand new password' });

// Every limit, by asking until the API says no.
const LIMITS = [
  ['signup', { email: 'x', password: 'x' }], ['login', { email: 'x', password: 'x' }], ['verify', { token: 'x' }],
  ['reset-password', { token: 'x' }], ['forgot-password', { email: 'x' }], ['preferences', {}], ['resend-verification', {}], ['delete-account', {}],
];
const limits = {};
for (const [i, [route, body]] of LIMITS.entries()) {
  const headers = { 'x-forwarded-for': `203.0.113.${i + 1}`, 'content-type': 'application/json', origin };
  let n = 0;
  let last;
  do {
    last = await fetch(`${base}/api/auth/${route}`, { method: 'POST', headers, body: JSON.stringify(body) });
    n += 1;
  } while (last.status !== 429 && n < 200);
  limits[route] = { allowed: n - 1, window: `${Math.ceil(Number(last.headers.get('retry-after')) / 60)} min`, body: normal(await last.json()) };
}

// The last of them may have left after its answer did.
await new Promise((r) => setTimeout(r, 500));
const sent = Object.fromEntries(await Promise.all([ADA, BOB].map(async (to) => [to, (await mails(to)).map((m) => ({ ...m, text: m.text.replace(/token=[^\s&]+/, 'token=<token>') }))])));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify({ answers: records, limits, mails: sent }, null, 2)}\n`);
console.log(`${records.length} answers, ${Object.keys(limits).length} limits, ${Object.values(sent).flat().length} mails`);
