// The staging copy's own check, as its visitors see it (deploy/staging/check.sh runs it, in a container on the copy's two
// networks). Every page and every file answers, the headers are on all of them, the addresses of 0.x still lead somewhere,
// somebody can sign up and close the account again, and two visitors are counted apart.
//
// Each visitor has a made-up address, stated from where Cloudflare would stand. So a check uses up nobody's allowance, and
// can be run again.
import { randomBytes, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import https from 'node:https';
import http from 'node:http';
import net from 'node:net';

const { env } = process;
const SITE = 'pdf-editor.eightmile.co.uk';
const ORIGIN = env.STAGING_ORIGIN;
const agent = new https.Agent({ keepAlive: true, maxSockets: 8 });

let failed = 0;
const check = (what, ok, saw = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${what}${ok || saw === '' ? '' : `: ${saw}`}`);
};

/** Somebody nobody has seen: 198.18.0.0/15 is kept for tests of networks. */
const stranger = () => `198.${randomInt(18, 20)}.${randomInt(256)}.${randomInt(1, 255)}`;

/** One request to nginx: from Cloudflare's place, saying who the visitor is, or `inside`, from the app's own network. */
const ask = (path, { method = 'GET', visitor, inside = false, headers = {}, body, cookie } = {}) =>
  new Promise((resolve, reject) => {
    const sent = body === undefined ? undefined : JSON.stringify(body);
    const req = https.request(
      {
        host: inside ? 'staging-copy' : env.STAGING_EDGE_HOST,
        servername: SITE,
        path,
        method,
        agent,
        timeout: 20_000,
        headers: {
          host: SITE,
          ...(visitor ? { 'cf-connecting-ip': visitor } : {}),
          ...(sent ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(sent), origin: ORIGIN } : {}),
          ...(cookie ? { cookie } : {}),
          ...headers,
        },
      },
      res => {
        const parts = [];
        res.on('data', part => parts.push(part)).on('end', () => {
          const text = Buffer.concat(parts).toString('utf8');
          let json;
          try {
            json = JSON.parse(text);
          } catch {
            // Most answers are no JSON.
          }
          resolve({ status: res.statusCode, headers: res.headers, all: res.headersDistinct, text, json });
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error(`${path} did not answer in twenty seconds`))).on('error', reject).end(sent);
  });

const inTurn = async (items, each) => {
  // Eight at a time, and a new visitor for every forty requests: nginx has a ceiling for each.
  let next = 0;
  let visitor;
  const work = async () => {
    while (next < items.length) {
      if (next % 40 === 0) visitor = stranger();
      const item = items[next];
      next += 1;
      await each(item, visitor);
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
};

// ---------------------------------------------------------------------------------------------------- the headers
const HEADERS = {
  'strict-transport-security': /^max-age=31536000/,
  'x-content-type-options': /^nosniff$/,
  'x-frame-options': /^DENY$/,
  'content-security-policy': /^default-src 'self';.* connect-src 'self';/,
  'referrer-policy': /^strict-origin(-when-cross-origin)?$/,
  'permissions-policy': /camera=\(\)/,
  'cache-control': /./,
};
const badHeaders = new Map();
const answers = async (path, visitor, options) => {
  const res = await ask(path, { visitor, ...options });
  for (const [name, wanted] of Object.entries(HEADERS)) {
    const said = res.all[name] ?? [];
    if (said.length !== 1 || !wanted.test(said[0])) badHeaders.set(`${name} on ${path.split('?')[0]}`, said.join(' | ') || 'missing');
  }
  if (res.headers['x-powered-by'] || /\d/.test(res.headers.server ?? '')) badHeaders.set(`what runs it, on ${path}`, res.headers['x-powered-by'] ?? res.headers.server);
  return res;
};

// ---------------------------------------------------------------------------------------------------- the image
const health = await answers('/api/health', stranger());
check(`the API is up, has its database and is version ${env.EXPECTED_VERSION}`, health.status === 200 && health.json?.ok === true && health.json?.version === env.EXPECTED_VERSION, health.text.slice(0, 200));
const open = port =>
  new Promise(resolve => {
    const socket = net.connect(port, 'pdf-editor-core');
    socket.on('connect', () => resolve(true)).on('error', () => resolve(false)).on('close', () => socket.destroy());
    setTimeout(() => resolve(false), 3_000).unref();
  });
const ports = await Promise.all([5000, 5001, 5002, 3000].map(open));
check("the image listens on its own ports, though its settings say PORT=3000", ports.join() === 'true,true,true,false', ports.join());

// ---------------------------------------------------------------------------------------------------- pages and files
const PAGES = ['/', '/edit-pdf-text', '/fill-pdf-form', '/sign-pdf', '/redact-pdf', '/merge-pdf', '/compress-pdf', '/pdf-to-jpg', '/ocr-pdf', '/compare-pdf', '/annotate-pdf', '/create-pdf-form', '/crop-pdf', '/privacy', '/terms', '/cookies', '/changelog', '/app', '/app/verify', '/app/reset'];
const FILES = ['/sitemap.xml', '/robots.txt'];
const titles = new Map();
const pages = new Map();
const bad = [];
await inTurn(PAGES, async (path, visitor) => {
  const res = await answers(path, visitor);
  const title = /<title>([^<]+)<\/title>/.exec(res.text)?.[1];
  if (res.status !== 200 || !/^text\/html/.test(res.headers['content-type'] ?? '') || !title) bad.push(`${path} ${res.status}`);
  titles.set(path, title);
  pages.set(path, res.text);
});
check(`all ${PAGES.length} pages answer, each with a title`, bad.length === 0, bad.join(', '));

const files = readFileSync('/check/paths.txt', 'utf8').split('\n').filter(Boolean);
bad.length = 0;
await inTurn([...files, ...FILES], async (path, visitor) => {
  const res = await answers(path, visitor);
  const hashed = /^\/((app\/)?_next\/static|app\/ocr\/[0-9a-f]{12})\//.test(path);
  const kept = /immutable/.test(res.headers['cache-control'] ?? '');
  if (res.status !== 200 || kept !== hashed) bad.push(`${path} ${res.status} ${res.headers['cache-control']}`);
});
check(`all ${files.length + FILES.length} files in the image answer, and only those with a hash in their name are kept for a year`, bad.length === 0 && files.length > 20, bad.slice(0, 8).join(', ') || `only ${files.length} files`);

// Every address that a page names, once: links, scripts, styles, pictures.
const found = new Map();
const outside = new Set();
const loadedFromOutside = new Set();
for (const [page, html] of pages) {
  for (const [, tag, rest] of html.matchAll(/<(a|link|script|img|source|iframe|form)\b([^>]*)>/g)) {
    for (const [, name, value] of rest.matchAll(/\b(href|src|action)="([^"]*)"/g)) {
      const url = new URL(value.replaceAll('&amp;', '&'), `https://${SITE}${page}`);
      if (url.protocol !== 'https:') continue;
      if (url.host === SITE) found.set(url.pathname + url.search, page);
      else {
        outside.add(url.host);
        const canonical = tag === 'link' && !/rel="(stylesheet|preload|icon|modulepreload|preconnect|dns-prefetch)/.test(rest);
        if (name !== 'href' || (tag === 'link' && !canonical)) loadedFromOutside.add(url.host);
      }
    }
  }
}
bad.length = 0;
await inTurn([...found.keys()], async (path, visitor) => {
  let res = await answers(path, visitor);
  if (res.status >= 300 && res.status < 400) res = await answers(new URL(res.headers.location, `https://${SITE}${path}`).pathname, visitor);
  if (res.status !== 200) bad.push(`${path} ${res.status} (on ${found.get(path)})`);
});
check(`all ${found.size} addresses of ours that the pages name answer`, bad.length === 0 && found.size > 20, bad.join(', '));
check('no page loads anything from another host', loadedFromOutside.size === 0, [...loadedFromOutside].join(', '));
console.log(`      the pages link to: ${[...outside].sort().join(', ') || 'nobody else'}`);

const listed = [...(await ask('/sitemap.xml', { visitor: stranger() })).text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
const unlisted = PAGES.filter(path => !path.startsWith('/app') && !listed.includes(new URL(path, `https://${SITE}`).href) && !listed.includes(`https://${SITE}${path === '/' ? '' : path}`));
check(`the sitemap lists every public page under ${SITE}`, unlisted.length === 0 && listed.every(url => url.startsWith(`https://${SITE}`)), `${unlisted} | ${listed}`);

// ---------------------------------------------------------------------------------------------------- old addresses
const moved = async (path, status, to) => {
  const res = await answers(path, stranger());
  return res.status === status && res.headers.location === to ? '' : `${path} ${res.status} ${res.headers.location}`;
};
const wrong = [
  await moved('/verify?token=abc', 302, '/app/verify?token=abc'),
  await moved('/reset?token=abc', 302, '/app/reset?token=abc'),
  ...(await Promise.all(['privacy', 'terms', 'cookies', 'edit-pdf-text', 'fill-pdf-form', 'sign-pdf', 'redact-pdf', 'merge-pdf'].map(name => moved(`/${name}.html`, 308, `/${name}`)))),
  await moved('/index.html', 308, '/'),
].filter(Boolean);
check('every address of 0.x leads to the one it has now, a token in it included', wrong.length === 0, wrong.join(', '));
const old = await Promise.all(['/assets/index-0x.js', '/fonts/0x.woff2'].map(path => answers(path, stranger())));
check("0.x's own files come from its static service", old.every(res => res.status === 200 && res.headers['x-served-by'] === 'old-static'), old.map(res => res.status).join());
const plain = await new Promise((resolve, reject) => http.get({ host: 'staging-copy', path: '/sign-pdf?a=b', headers: { host: SITE } }, resolve).on('error', reject));
check('plain http is only a way to https', plain.statusCode === 308 && plain.headers.location === `https://${SITE}/sign-pdf?a=b`, `${plain.statusCode} ${plain.headers.location}`);
const none = await answers('/there-is-no-such-page', stranger());
const noRoute = await answers('/api/there-is-no-such-route', stranger());
check('what is not there is a 404: a page to a reader, JSON to a program', none.status === 404 && /<title>/.test(none.text) && noRoute.status === 404 && typeof noRoute.json?.message === 'string', `${none.status} ${noRoute.status} ${noRoute.text.slice(0, 80)}`);
// Whatever it logs of these is found with the logs, below.
const pictures = await Promise.all(['/_next/image?url=/og-image.png&w=1920&q=75', '/app/_next/image?url=/app/icon.svg&w=1920&q=75'].map(path => answers(path, stranger())));
check('nobody has pictures made in other sizes', pictures.every(res => res.status === 404), pictures.map(res => res.status).join());
const lost = await answers('/app/_next/static/chunks/gone-0123456789.js', stranger());
check('a missing file with a hash in its name is not kept', lost.status === 404 && lost.headers['cache-control'] === 'no-cache', `${lost.status} ${lost.headers['cache-control']}`);

// ---------------------------------------------------------------------------------------------------- an account
const me = stranger();
const email = `staging-check-${randomBytes(5).toString('hex')}@example.com`;
const password = randomBytes(15).toString('base64url');
const mail = async (to, pattern) => {
  for (let tries = 0; tries < 40; tries += 1) {
    const { messages } = await (await fetch(`${env.STAGING_MAIL_URL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json();
    for (const { ID } of messages) {
      const { Text } = await (await fetch(`${env.STAGING_MAIL_URL}/api/v1/message/${ID}`)).json();
      const match = pattern.exec(Text);
      if (match) return match;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return undefined;
};
const signedUp = await answers('/api/auth/signup', me, { method: 'POST', body: { email, password } });
check('somebody signs up', signedUp.status === 201 && signedUp.json?.ok === true && !signedUp.headers['set-cookie'], `${signedUp.status} ${signedUp.text}`);
const link = await mail(email, /(https:\/\/\S+)\/app\/verify\?token=([\w-]+)/);
check(`the email comes, over TLS and signed in, and its link begins with ${ORIGIN}`, link?.[1] === ORIGIN, link?.[1] ?? 'no email in twenty seconds');
const token = link?.[2] ?? '';
const early = await answers('/api/auth/login', me, { method: 'POST', body: { email, password } });
const opened = await answers(`/verify?token=${token}`, me);
const landed = await answers(opened.headers.location ?? '/', me);
check('the link opens the page, which tells nobody the token', landed.status === 200 && landed.headers['referrer-policy'] === 'strict-origin' && landed.headers['cache-control'] === 'no-store', `${landed.status} ${landed.headers['referrer-policy']} ${landed.headers['cache-control']}`);
const verified = await answers('/api/auth/verify', me, { method: 'POST', body: { token } });
const [cookie = ''] = verified.headers['set-cookie'] ?? [];
const session = cookie.split(';')[0];
check('following it confirms the address and signs in', verified.status === 200 && session.startsWith('em_session='), `${verified.status} ${verified.text} (signing in before it: ${early.status})`);
check('the cookie is for this site over https only, and no script can read it', /; ?HttpOnly/i.test(cookie) && /; ?Secure/i.test(cookie) && /; ?SameSite=(Lax|Strict)/i.test(cookie), cookie.replace(session, 'em_session=…'));
const account = await answers('/api/auth/me', me, { cookie: session });
check('the account is theirs, and confirmed', account.json?.user?.email === email && account.json?.user?.verified === true, account.text);
const recorded = await answers('/api/downloads', me, { method: 'POST', cookie: session, body: { filename: 'check.pdf', pageCount: 3, byteSize: 1234 } });
const history = await answers('/api/downloads', me, { cookie: session });
check('a download is recorded and listed', recorded.status === 201 && JSON.stringify(history.json).includes('check.pdf'), `${recorded.status} ${history.text.slice(0, 200)}`);
const elsewhere = await answers('/api/downloads', me, { method: 'POST', cookie: session, headers: { origin: 'https://example.com' }, body: { filename: 'forged.pdf' } });
check('a page of another site cannot write for them', elsewhere.status === 403 && elsewhere.json?.error === 'forbidden_origin', `${elsewhere.status} ${elsewhere.text}`);
const closed = await answers('/api/auth/delete-account', me, { method: 'POST', cookie: session, body: { password } });
const gone = await answers('/api/auth/me', me, { cookie: session });
check('they close the account, and are signed out', closed.status === 200 && gone.status === 401, `${closed.status} ${gone.status}`);

// ---------------------------------------------------------------------------------------------------- two visitors
const forgot = (visitor, options = {}) => answers('/api/auth/forgot-password', visitor, { method: 'POST', body: { email: 'nobody@example.com' }, ...options });
const statuses = async calls => {
  const seen = [];
  for (const call of calls) seen.push((await call()).status);
  return seen.join(' ');
};
const [one, two] = [stranger(), stranger()];
const first = await statuses([1, 2, 3, 4].map(() => () => forgot(one)));
check('one visitor is stopped at their limit', first === '200 200 200 429', first);
const second = await statuses([() => forgot(two)]);
check('another is not: the two are counted apart', second === '200', second);
const claimed = await statuses([() => forgot(one, { headers: { 'x-forwarded-for': stranger() } }), () => forgot(one, { headers: { 'x-real-ip': stranger() } })]);
check('the first cannot be somebody else by saying so', claimed === '429 429', claimed);
const uninvited = await statuses([1, 2, 3, 4].map(() => () => forgot(stranger(), { inside: true })));
check('and a caller who is not Cloudflare is counted by their own address, whatever they state', uninvited === '200 200 200 429', uninvited);

check('every answer had each security header, once', badHeaders.size === 0, [...badHeaders].slice(0, 6).map(([what, said]) => `${what}: ${said}`).join('; '));

// For check.sh, which looks for them in the logs.
writeFileSync('/check/planted.txt', [token, password, session.split('=')[1], email].filter(Boolean).join('\n') + '\n');
// The last emails are sent after the answers.
await new Promise(resolve => setTimeout(resolve, 2_000));
const emptied = await fetch(new URL('/api/v1/messages', env.STAGING_MAIL_URL), { method: 'DELETE' });
if (!emptied.ok) check('the mailbox is empty again', false, emptied.status);
process.exit(failed > 0 ? 1 : 0);
