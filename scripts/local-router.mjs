#!/usr/bin/env node
// One local origin. In production nginx splits one host between the API, the editor and the site; this does the same on a
// laptop, in plain Node. A file that is dropped on a page of the site reaches the editor through IndexedDB, which the two
// share only when they have one address.
//
//   pnpm dev:router [--port 5013] [--api 5011] [--client 5010] [--site 5012]
//
// or the same as ROUTER_PORT, API_PORT, CLIENT_PORT and SITE_PORT. It starts none of the three. One that is not running
// answers 502, with a line that says which. The API refuses a write from an address other than its APP_ORIGIN, so the router
// prints what that has to be for somebody to sign in here.
//
// Its own test: node --test scripts/local-router.test.mjs

import http from 'node:http';
import net from 'node:net';

/** Where each is when it is started as docs/runbooks/local-development.md says, and the router after them. */
export const DEFAULT_PORTS = { router: 5013, api: 5011, client: 5010, site: 5012 };

const FLAGS = { '--port': 'router', '--api': 'api', '--client': 'client', '--site': 'site' };
const ENV = { router: 'ROUTER_PORT', api: 'API_PORT', client: 'CLIENT_PORT', site: 'SITE_PORT' };
const START = { api: 'pnpm api:dev', client: 'pnpm client:dev', site: 'pnpm site:dev' };

const portOf = (value, from) => {
  if (!/^\d{1,5}$/.test(value ?? '') || Number(value) > 65_535) throw new Error(`local-router: ${from} must be a port number`);
  return Number(value);
};

/** The ports from the flags, then the environment, then the defaults. */
export const readPorts = (argv = [], env = {}) => {
  const ports = { ...DEFAULT_PORTS };
  for (const [name, key] of Object.entries(ENV)) if (env[key]) ports[name] = portOf(env[key], key);
  // pnpm hands on the `--` that stands before the flags.
  const flags = argv.filter(arg => arg !== '--');
  for (let at = 0; at < flags.length; at += 2) {
    const name = FLAGS[flags[at]];
    if (!name) throw new Error(`local-router: ${flags[at]} is not one of ${Object.keys(FLAGS).join(', ')}`);
    ports[name] = portOf(flags[at + 1], flags[at]);
  }
  return ports;
};

/** Which of the three answers an address: what nginx says in production. */
export const appFor = url => {
  // Looked at as it is and not parsed: `//` is no address, and may be asked for all the same.
  return /^\/(api|app)(?=[/?]|$)/.exec(url)?.[1]?.replace('app', 'client') ?? 'site';
};

// The host is kept as the browser sent it, so that whoever redirects leads back here.
const forwarded = ({ headers, socket }) => ({
  ...headers,
  'x-forwarded-for': socket.remoteAddress,
  'x-forwarded-host': headers.host,
  'x-forwarded-proto': 'http',
});

/** What it says when it is ready. */
export const greeting = ports => {
  const origin = `http://localhost:${ports.router}`;
  return [
    `local-router: ${origin}, with the API from ${ports.api}, the editor from ${ports.client} and the site from ${ports.site}.`,
    `To sign in there, the API needs APP_ORIGIN=${origin} in configs/.env, and to be started again.`,
  ].join('\n');
};

/** The router, not yet listening. */
export const createRouter = (ports, { host = 'localhost' } = {}) => {
  const server = http.createServer((request, response) => {
    const app = appFor(request.url);
    const upstream = http.request({ host, port: ports[app], method: request.method, path: request.url, headers: forwarded(request) }, answer => {
      response.writeHead(answer.statusCode, answer.rawHeaders);
      answer.pipe(response);
    });
    upstream.on('error', () => {
      if (response.headersSent) return response.destroy();
      response.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
      response.end(`local-router: nothing answers on port ${ports[app]}. Start it with ${START[app]}.\n`);
    });
    request.pipe(upstream);
  });

  // What tells an open page that its source has changed, in development.
  server.on('upgrade', (request, socket, head) => {
    const upstream = net.connect(ports[appFor(request.url)], host, () => {
      const lines = Object.entries(forwarded(request)).flatMap(([name, value]) => [value].flat().map(each => `${name}: ${each}`));
      upstream.write(`${request.method} ${request.url} HTTP/1.1\r\n${lines.join('\r\n')}\r\n\r\n`);
      upstream.write(head);
      upstream.pipe(socket).pipe(upstream);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  return server;
};

if (import.meta.main) {
  try {
    const ports = readPorts(process.argv.slice(2), process.env);
    createRouter(ports)
      .on('error', error => {
        console.error(`local-router: ${error.code === 'EADDRINUSE' ? `port ${ports.router} is taken. Choose another with --port.` : error.message}`);
        process.exitCode = 1;
      })
      .listen(ports.router, () => console.log(greeting(ports)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
