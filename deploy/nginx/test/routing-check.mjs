// Sends requests through nginx to the stand-ins (stub.mjs) and checks where each arrives and what comes back. routing.sh
// runs one phase at a time, each from a container with an address of its own, because the rate limits count by address:
//
//   node routing-check.mjs <phase>
//
// The API's routes are read from the contracts' source (/routes.ts), so a route that moves out of nginx's reach fails.

import { readFileSync } from 'node:fs';
import { connect } from 'node:http2';
import { request } from 'node:https';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const HOST = 'pdf-editor.eightmile.co.uk';
const ORIGIN = `https://${HOST}`;
const me = Object.values(networkInterfaces()).flat().find(({ family, internal }) => family === 'IPv4' && !internal).address;

let failed = 0;
/** Prints what failed, and with VERBOSE set what passed too. */
const check = (ok, what) => {
  if (!ok) failed += 1;
  if (!ok || process.env.VERBOSE) console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`);
};

const send = async (method, path, { headers = {}, body, origin = ORIGIN } = {}) => {
  const res = await fetch(origin + path, { method, headers, body, redirect: 'manual' });
  const text = await res.text();
  let sent;
  try {
    sent = JSON.parse(text);
  } catch {
    sent = undefined;
  }
  return { status: res.status, headers: res.headers, text, sent };
};

/** Over HTTP/1.1, with the path as it is written and every header as it came: `fetch` tidies the one and folds the other. */
const sendRaw = (method, path, body) =>
  new Promise((resolve, reject) => {
    const req = request({ host: HOST, path, method });
    req.on('response', res => (resolve({ status: res.statusCode, names: res.rawHeaders.filter((_, n) => n % 2 === 0).map(name => name.toLowerCase()) }), res.resume()));
    req.on('error', reject).end(body);
  });

const routes = Object.fromEntries(
  [...readFileSync('/routes.ts', 'utf8').matchAll(/^ {2}(\w+): \{ method: '(\w+)', path: '([^']+)', auth: '(\w+)'/gm)].map(([, name, method, path]) => [name, { method: method.toUpperCase(), path }]),
);
const PASSWORD_ROUTES = ['signUp', 'signIn', 'resetPassword', 'deleteAccount'].map(name => routes[name]);
const JSON_BODY = { headers: { 'content-type': 'application/json' }, body: '{}' };
const withBody = ({ method }) => (method === 'POST' ? JSON_BODY : {});

const TOKEN = 'token-under-test';
const YEAR = 'public, max-age=31536000, immutable';
const CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

const isPrivate = path => /^\/(app|api)(\/|\?|$)/.test(path);
const hasToken = path => /^\/(app\/)?(verify|reset)\/?(\?|$)/.test(path);
const cacheFor = (path, status) => {
  if (path.startsWith('/api/') || hasToken(path)) return 'no-store';
  return status === 200 && /^\/((app\/)?_next\/static|assets|app\/ocr\/[0-9a-f]{12})\//.test(path) ? YEAR : 'no-cache';
};

/** What every answer carries, whoever wrote it. */
const wanted = (path, status) => ({
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'content-security-policy': CSP,
  'referrer-policy': hasToken(path) ? 'strict-origin' : 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'x-robots-tag': isPrivate(path) ? 'noindex, nofollow' : null,
  'cache-control': cacheFor(path, status),
  expires: null,
  // Seconds until the next is let through, which only a refusal says.
  'retry-after': null,
  server: 'nginx',
});
const headersOf = (path, res, others = {}) => {
  for (const [name, value] of Object.entries({ ...wanted(path, res.status), ...others })) {
    if (res.headers.get(name) !== value) check(false, `     ${path} (${res.status}): ${name} is ${res.headers.get(name)} (want ${value})`);
  }
};

const phases = {
  /** Each kind of path arrives at its own server, with the visitor's real address and the hardening headers. */
  async routes() {
    check(Object.keys(routes).length >= 13, `routes.ts was read: ${Object.keys(routes).length} routes`);
    const forged = { 'x-forwarded-for': '8.8.8.8', 'cf-connecting-ip': '8.8.4.4', 'x-real-ip': '1.1.1.1', 'x-forwarded-host': 'evil.example', forwarded: 'for=9.9.9.9' };
    const arrives = async (app, method, path, init = {}) => {
      const res = await send(method, path, { ...init, headers: { ...init.headers, ...forged } });
      const { sent } = res;
      check(res.status === 200 && sent?.app === app && sent.url === path && sent.method === method, `${method} ${path} → ${res.status} ${sent?.app} (want ${app})`);
      headersOf(path, res);
      const told = sent?.headers ?? {};
      check(
        told['x-forwarded-for'] === me && told['x-forwarded-proto'] === 'https' && told.host === HOST && told['x-forwarded-host'] === HOST,
        `     what it was told: ${told['x-forwarded-for']} ${told['x-forwarded-proto']} ${told.host} ${told['x-forwarded-host']} (want ${me} https and the site twice)`,
      );
    };
    for (const route of Object.values(routes)) {
      if (!PASSWORD_ROUTES.includes(route)) await arrives('api', route.method, route.path, withBody(route));
    }
    await arrives('api', 'GET', '/api/downloads?limit=5');
    for (const path of ['/app', '/app?task=redact', '/app/', '/app/anything', '/app/eight-mile-pdf-favicon.png', '/app/_next/static/chunks/a.js', '/app/fonts/lato-bold.ttf', '/app/ocr/0123456789ab/eng.traineddata.gz', '/app/ocr/eng.traineddata.gz', `/app/verify?token=${TOKEN}`, `/app/reset?token=${TOKEN}`, `/app/reset/?token=${TOKEN}`]) {
      await arrives('client', 'GET', path);
    }
    for (const path of ['/', '/edit-pdf-text', '/redact-pdf?utm_source=a', '/privacy', '/changelog', '/index.html', '/privacy.html', '/robots.txt', '/sitemap.xml', '/og-image.png', '/_next/static/chunks/a.js', '/apple', '/verified', '/application/verify', '/nothing-here', '/nothing.html']) {
      await arrives('site', 'GET', path);
    }
    for (const path of ['/assets/index-4f2a.js', '/assets/pdf.worker.min-9c1e.js', '/fonts/lato-bold.ttf']) await arrives('old', 'GET', path);

    for (const path of ['/api/health', '/app', '/', '/_next/static/a.js', '/assets/a.js']) {
      const { names } = await sendRaw('GET', path);
      const twice = names.filter((name, n) => names.indexOf(name) !== n);
      check(twice.length === 0, `GET ${path}: headers sent twice → ${twice.join(', ') || 'none'} (want none)`);
    }
    // A hashed file that is not there is asked for again: it may be there after the next deploy.
    for (const path of ['/app/_next/static/gone.js?status=404', '/_next/static/gone.js?status=404', '/assets/gone.js?status=404', '/app/ocr/0123456789ab/gone.wasm?status=404', '/?status=500', '/api/auth/me?status=401']) {
      const res = await send('GET', path);
      check(res.status === Number(path.slice(-3)), `GET ${path} → ${res.status}`);
      headersOf(path, res);
    }
    // What 0.x's files have no answer for is said in our words: its own page names its server's version.
    for (const status of [400, 403, 404, 405, 416, 500]) {
      const res = await send('GET', `/assets/gone.js?status=${status}`);
      check(res.status >= 400 && !/nginx/.test(res.text), `GET /assets/gone.js, which 0.x answers with ${status} → ${res.status} ${JSON.stringify(res.text.slice(0, 60))} (want no word of its server)`);
    }
    // And as the text it is, whatever the address ends in: nginx would go by the ending, and call it a script.
    for (const ending of ['js', 'css', 'woff2', 'png', 'html', 'nothing']) {
      const res = await send('GET', `/assets/gone.${ending}?status=404`);
      check(res.headers.get('content-type') === 'text/plain; charset=utf-8', `GET /assets/gone.${ending}, which is not there → ${res.headers.get('content-type')} (want text/plain)`);
    }
    // The API's own limits are an hour long, and it says so itself: its word is passed on, and nginx adds none.
    const full = await send('POST', '/api/auth/forgot-password?status=429', JSON_BODY);
    check(full.status === 429, `the API refuses → ${full.status}`);
    headersOf('/api/auth/forgot-password', full, { 'retry-after': '3456' });

    const leads = async (from, status, to, origin = ORIGIN) => {
      const res = await send('GET', from, { origin });
      check(res.status === status && res.headers.get('location') === to, `GET ${origin}${from} → ${res.status} ${res.headers.get('location')} (want ${status} ${to})`);
      if (origin === ORIGIN) headersOf(from, res);
    };
    for (const page of ['verify', 'reset']) {
      await leads(`/${page}?token=${TOKEN}`, 302, `/app/${page}?token=${TOKEN}`);
      await leads(`/${page}/?token=${TOKEN}`, 302, `/app/${page}?token=${TOKEN}`);
      await leads(`/${page}`, 302, `/app/${page}`);
    }
    await leads(`/verify?token=${TOKEN}`, 308, `${ORIGIN}/verify?token=${TOKEN}`, `http://${HOST}`);

    // What nginx may take, which is a little more than the API does.
    const fits = await send('POST', '/api/downloads', { body: Buffer.alloc(128 * 1024) });
    check(fits.status === 200 && fits.sent.bytes === 128 * 1024, `a body of 128 KB → ${fits.status}, ${fits.sent?.bytes} bytes`);
    const over = await send('POST', '/api/downloads', { body: Buffer.alloc(128 * 1024 + 1) });
    check(over.status === 413 && over.sent?.error === 'invalid', `one byte more → ${over.status} ${over.text} (want 413 in the API's shape)`);
    headersOf('/api/downloads', over);

    const late = await send('GET', '/api/auth/me?wait=40000');
    check(late.status === 503 && late.sent?.error === 'unavailable', `an answer that takes 40 seconds → ${late.status} (want 503)`);
  },

  /** Six passwords, then one every ten seconds, whichever route they are for and whatever address the caller claims. */
  async passwords() {
    const answers = [];
    for (let n = 0; n < 8; n += 1) {
      const route = PASSWORD_ROUTES[n % PASSWORD_ROUTES.length];
      answers.push(await send(route.method, route.path, { ...JSON_BODY, headers: { 'x-forwarded-for': `8.8.8.${n}`, 'cf-connecting-ip': `8.8.4.${n}` } }));
    }
    const statuses = answers.map(({ status }) => status);
    check(String(statuses) === '200,200,200,200,200,200,429,429', `eight passwords, a new address claimed each time → ${statuses}`);
    const refused = answers.at(-1);
    check(refused.sent?.message?.startsWith('Too many requests') && refused.sent.error === 'rate_limited', `     the refusal: ${refused.text}`);
    headersOf('/api/auth/login', refused, { 'retry-after': '10' });
    // Other spellings that nginx, or the API, reads as the same path, so that none is a way round the count.
    for (const spelling of ['/api/auth//login', '/api/auth/%6cogin', '/api/auth/./login', '/api/x/../auth/login', '/api/auth/login?a=1', '/api/auth/login/']) {
      const { status } = await sendRaw('POST', spelling, '{}');
      check(status === 429, `     POST ${spelling} → ${status} (want 429)`);
    }
    for (const [method, path] of [['GET', '/api/auth/me'], ['POST', '/api/auth/logout'], ['POST', '/api/auth/verify'], ['POST', '/api/downloads'], ['GET', '/app']]) {
      const res = await send(method, path);
      check(res.status === 200, `     ${method} ${path} → ${res.status} (want 200: it brings no password)`);
    }
    // What the refusal said is so: not a moment later is needed.
    await sleep(10_000);
    const [again, more] = [await send('POST', '/api/auth/login', JSON_BODY), await send('POST', '/api/auth/login', JSON_BODY)];
    check(again.status === 200 && more.status === 429, `ten seconds later, two passwords → ${again.status},${more.status} (want 200,429)`);
  },

  /** The other ceilings: what a page and its files need passes, and a flood does not. */
  async floods() {
    // Over one connection, so that a slow machine cannot spread them over the seconds in which a ceiling gives way.
    const flood = async (method, path, count) => {
      const session = connect(ORIGIN);
      const answerOf = () =>
        new Promise((resolve, reject) => {
          const stream = session.request({ ':method': method, ':path': path });
          let answer;
          stream.on('response', headers => (answer = { status: headers[':status'], wait: headers['retry-after'] }));
          stream.on('error', reject).on('end', () => resolve(answer)).resume().end();
        });
      const answers = await Promise.all(Array.from({ length: count }, answerOf));
      session.close();
      const refusals = answers.filter(({ status }) => status === 429);
      const waits = [...new Set(refusals.map(({ wait }) => wait))].join();
      check(refusals.length === 0 || waits === '1', `     those refused of ${path} are told to wait: ${waits} (want 1 second)`);
      return { passed: answers.filter(({ status }) => status === 200).length, refused: refusals.length };
    };
    const files = await flood('GET', '/app/_next/static/a.js', 300);
    check(files.passed === 300, `300 of the editor's files at once → ${files.passed} passed (want all)`);
    await sleep(6_000);
    const engine = await flood('GET', '/app/ocr/0123456789ab/worker.js', 300);
    check(engine.passed === 300, `300 of what recognises text at once → ${engine.passed} passed (want all, by the count of the files)`);
    const api = await flood('GET', '/api/auth/me', 400);
    check(api.passed >= 101 && api.refused > 0, `400 calls of /api at once → ${api.passed} passed, ${api.refused} refused`);
    await sleep(1_000);
    const next = await send('GET', '/api/auth/me');
    check(next.status === 200, `a second later, one more → ${next.status} (want 200)`);
    await sleep(6_000);
    const pages = await flood('GET', '/', 400);
    check(pages.passed >= 101 && pages.refused > 0, `400 pages at once → ${pages.passed} passed, ${pages.refused} refused`);
    await sleep(6_000);
    const health = await flood('GET', '/api/health', 400);
    check(health.passed >= 21 && health.refused > 0, `400 health checks at once → ${health.passed} passed, ${health.refused} refused`);
  },

  /** Everything that can go wrong with a link from an email, each of which nginx would put in its log with the whole address. */
  async tokens() {
    const link = `/app/verify?token=${TOKEN}`;
    const broken = await send('GET', `${link}&fault=header`);
    check(broken.status === 503, `an answer with a broken header → ${broken.status} (want 503)`);
    const cut = await send('GET', `${link}&fault=cut`).then(() => 'whole', () => 'cut');
    check(cut === 'cut', `an answer that ends halfway → ${cut} (want cut)`);
    const late = await send('GET', `/app/reset?token=${TOKEN}&wait=40000`);
    check(late.status === 503, `a page that takes 40 seconds → ${late.status} (want 503)`);
    const bodied = await send('POST', link, { body: Buffer.alloc(200 * 1024) });
    check(bodied.status === 413, `a body that is too large, sent to a link → ${bodied.status} (want 413)`);
    const refused = [];
    for (let n = 0; n < 60; n += 1) refused.push(...(await Promise.all(Array.from({ length: 5 }, () => send('GET', link)))).map(({ status }) => status));
    check(refused.includes(429), `300 openings of a link → ${refused.filter(status => status === 429).length} refused (want some)`);
    // A script of the page, asked for with what the page's policy lets a browser say about it.
    const policy = (await send('GET', `/reset?token=${TOKEN}`)).headers.get('referrer-policy');
    check(policy === 'strict-origin', `the page of a link tells the next address: ${policy} (want its host alone)`);
  },

  /** From an address of Cloudflare's: the visitor it states is the one who is counted, and the one the API is told of. */
  async cloudflare() {
    const from = visitor => ({ ...JSON_BODY, headers: { 'cf-connecting-ip': visitor, 'x-forwarded-for': '8.8.8.8' } });
    const signIn = visitor => send('POST', '/api/auth/login', from(visitor));
    const first = await signIn('203.0.113.1');
    check(first.sent?.headers['x-forwarded-for'] === '203.0.113.1', `through Cloudflare, the API is told of ${first.sent?.headers['x-forwarded-for']} (want 203.0.113.1)`);
    const others = await Promise.all(Array.from({ length: 9 }, (_, n) => signIn(`203.0.113.${n + 10}`)));
    check(others.every(({ status }) => status === 200), `nine more visitors sign in → ${others.map(({ status }) => status)}`);
    const same = [];
    for (let n = 0; n < 7; n += 1) same.push((await signIn('203.0.113.1')).status);
    check(same.at(-1) === 429, `the first goes on → ${same} (want 429 in the end)`);

    // One subscriber has a whole /64 of IPv6, so that is one caller, however its addresses are written, and its neighbour is
    // another. An IPv4 address is one caller, also when it is written as IPv6.
    const signIns = async visitors => {
      const statuses = [];
      for (const visitor of visitors) statuses.push((await signIn(visitor)).status);
      return String(statuses);
    };
    const [six, one] = ['200,200,200,200,200,200', '200'];
    const callers = [
      ['2001:db8::1', '2001:db8::2', '2001:DB8:0:0:ffff::', '2001:0db8:0000:0000:0000:0000:0000:0004', '2001:db8::5:6:7:8', '2001:db8:0:0:1::', '2001:db8::9'],
      // Addresses are matched as bytes, and 0a is a line's end.
      ['2001:db8:a0a:a0a::1', '2001:db8:a0a:a0a::a0a', '2001:db8:a0a:a0a:a0a:a0a:a0a:a0a', '2001:db8:a0a:a0a::4', '2001:db8:a0a:a0a::5', '2001:db8:a0a:a0a::a', '2001:db8:a0a:a0a::7'],
      ['203.0.113.77', '::ffff:203.0.113.77', '::FFFF:cb00:714d', '0:0:0:0:0:ffff:203.0.113.77', '203.0.113.77', '203.0.113.77', '::ffff:203.0.113.77'],
    ];
    for (const spellings of callers) {
      const statuses = await signIns(spellings);
      check(statuses === `${six},429`, `one caller, as ${spellings[0]} and six more → ${statuses} (want the seventh refused)`);
    }
    const neighbours = ['2001:db8:0:1::1', '2001:db9::1', '2001:db8:a0a:a0b::1', '203.0.113.78', '::ffff:203.0.113.79'];
    const statuses = await signIns(neighbours);
    check(statuses === neighbours.map(() => one).join(), `their neighbours → ${statuses} (want 200)`);
    const told = await signIn('2001:db8:7::1:2');
    check(told.sent?.headers['x-forwarded-for'] === '2001:db8:7::1:2', `the API is told of ${told.sent?.headers['x-forwarded-for']} (want the whole address)`);
  },

  /** With no server behind it, as when a deploy has failed: a page for a reader, the API's own shape for a program. */
  async away() {
    for (const path of ['/', '/privacy', '/og-image.png', '/app', '/app/anything', `/app/verify?token=${TOKEN}`]) {
      const res = await send('GET', path);
      check(res.status === 503 && res.text.includes('Eight Mile PDF is not answering') && res.headers.get('content-type') === 'text/html; charset=utf-8', `GET ${path} → ${res.status} ${res.headers.get('content-type')} (want 503 and the page)`);
      headersOf(path, res);
    }
    for (const [method, path] of [['POST', '/api/downloads'], ['GET', '/api/auth/me'], ['GET', '/api/health']]) {
      const res = await send(method, path);
      check(res.status === 503 && res.sent?.error === 'unavailable', `${method} ${path} → ${res.status} ${res.text} (want 503 and the API's shape)`);
      headersOf(path, res);
    }
    for (const path of ['/_next/static/a.js', '/app/_next/static/a.js', '/assets/a.js']) {
      const file = await send('GET', path);
      check(file.status === 502 && !file.text.includes('is not answering'), `GET ${path} → ${file.status} (want 502, and no page for a script)`);
      headersOf(path, file);
    }
  },
};

const phase = phases[process.argv[2]];
if (!phase) {
  console.error(`usage: routing-check.mjs ${Object.keys(phases).join('|')}`);
  process.exit(2);
}
await phase();
console.log(`${process.argv[2]}: ${failed ? `${failed} FAILED` : 'ok'}`);
process.exit(failed ? 1 : 0);
