// Run with: node --test scripts/local-router.test.mjs

import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { after, before, test } from 'node:test';

import { appFor, createRouter, DEFAULT_PORTS, greeting, readPorts } from './local-router.mjs';

/** On every address, as the router itself: in a container `localhost` is one for whoever listens and another for whoever asks. */
const listening = server => new Promise(resolve => server.listen(0, () => resolve(server.address().port)));

/** Stands in for one of the three: says which it is, and what it was asked. */
const standIn = name =>
  http
    .createServer((request, response) => {
      let body = '';
      request.on('data', part => (body += part));
      request.on('end', () => {
        const { method, url, headers } = request;
        response.writeHead(201, { 'content-type': 'application/json', 'set-cookie': ['a=1', 'b=2'] });
        response.end(JSON.stringify({ name, method, url, body, host: headers.host, proto: headers['x-forwarded-proto'] }));
      });
    })
    .on('upgrade', (request, socket) => {
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nx-name: ${name} ${request.url}\r\n\r\n`);
      socket.pipe(socket);
    });

const servers = { api: standIn('api'), client: standIn('client') };
const ports = {};
let router;

before(async () => {
  for (const [name, server] of Object.entries(servers)) ports[name] = await listening(server);
  // Nothing listens for the site: a port that was given and closed again.
  const gone = http.createServer();
  ports.site = await listening(gone);
  await new Promise(resolve => gone.close(resolve));
  router = createRouter(ports);
  ports.router = await listening(router);
});

after(() => [router, ...Object.values(servers)].forEach(server => server.close()));

test('sends /api to the API, /app to the editor, and everything else to the site', () => {
  const answers = {
    '/api/health': 'api',
    '/api': 'api',
    '/app': 'client',
    '/app?task=redact': 'client',
    '/app/verify?token=x': 'client',
    '/app/_next/a.js': 'client',
  };
  for (const [url, app] of Object.entries(answers)) assert.equal(appFor(url), app, url);
  for (const url of ['/', '/redact-pdf', '/apple', '/application/app', '/apis', '/_next/a.js', '/?next=/app']) assert.equal(appFor(url), 'site', url);
  // Not an address on its own, and still something a browser asks for.
  for (const url of ['//', '///', '//app/x', '*']) assert.equal(appFor(url), 'site', url);
});

test('takes its ports from the flags, then the environment, then the defaults, and refuses what is none', () => {
  assert.deepEqual(readPorts(), DEFAULT_PORTS);
  assert.deepEqual(readPorts(['--', '--site', '1'], { SITE_PORT: '2', API_PORT: '3' }), { ...DEFAULT_PORTS, site: 1, api: 3 });
  assert.throws(() => readPorts(['--site', 'x']), /--site must be a port number/);
  assert.throws(() => readPorts(['--site']), /--site must be a port number/);
  assert.throws(() => readPorts([], { API_PORT: '99999' }), /API_PORT must be a port number/);
  assert.throws(() => readPorts(['--what', '1']), /--what is not one of/);
});

test('prints the address to open, and what the API needs before anybody can sign in at it', () => {
  assert.match(greeting({ ...DEFAULT_PORTS, router: 6000 }), /^local-router: http:\/\/localhost:6000, .*\n.*\bAPP_ORIGIN=http:\/\/localhost:6000\b/);
});

test('hands a request on as it came, and the answer back as it was', async () => {
  const response = await fetch(`http://localhost:${ports.router}/api/x?y=1`, { method: 'POST', body: 'hello' });
  assert.equal(response.status, 201);
  assert.deepEqual(response.headers.getSetCookie(), ['a=1', 'b=2']);
  assert.deepEqual(await response.json(), { name: 'api', method: 'POST', url: '/api/x?y=1', body: 'hello', host: `localhost:${ports.router}`, proto: 'http' });
});

test('says which one is not running, and how to start it', async () => {
  const response = await fetch(`http://localhost:${ports.router}/`);
  assert.equal(response.status, 502);
  assert.equal(await response.text(), `local-router: nothing answers on port ${ports.site}. Start it with pnpm site:dev.\n`);
});

test('passes a WebSocket through, both ways', async () => {
  const socket = net.connect(ports.router, 'localhost');
  const heard = [];
  const until = words => new Promise(resolve => socket.on('data', part => (heard.push(String(part)), heard.join('').includes(words) && resolve())));
  const opened = until('\r\n\r\n');
  socket.write('GET /app/_next/hmr HTTP/1.1\r\nhost: localhost\r\nconnection: Upgrade\r\nupgrade: websocket\r\n\r\n');
  await opened;
  assert.match(heard.join(''), /x-name: client \/app\/_next\/hmr/);
  const echoed = until('ping');
  socket.write('ping');
  await echoed;
  socket.destroy();
});
