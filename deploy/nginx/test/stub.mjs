// The servers behind nginx, as routing.sh's stand-in for them: one Node server per port, each answering every request
// with its own name and what it was sent, so that routing-check.mjs can tell which one nginx chose, and with which
// headers. Plain Node, no dependency.
//
// `?status=<n>` answers with that status, `?wait=<ms>` answers late. `?fault=cut` hangs up halfway through its answer, and
// `?fault=header` sends a header that is none. Port 5099 is the test's own switch: any request there closes the others, so
// nginx meets what a deploy that failed leaves behind.

import http from 'node:http';

const APPS = { 5000: 'api', 5001: 'client', 5002: 'site', 8080: 'old' };

const servers = Object.entries(APPS).map(([port, app]) =>
  http
    .createServer((req, res) => {
      let bytes = 0;
      req.on('data', chunk => (bytes += chunk.length));
      req.on('end', () => {
        const asked = new URL(req.url, 'http://stub.invalid').searchParams;
        setTimeout(() => {
          if (asked.get('fault') === 'cut') return void res.writeHead(200, { 'content-length': 1000 }).write('half', () => res.destroy());
          if (asked.get('fault') === 'header') return void req.socket.end('HTTP/1.1 200 OK\r\nno\0header\r\n\r\n');
          // The API sends the first two itself (apps/api/src/bootstrap.ts), and Next and 0.x's server the third.
          const own = app === 'api' ? { 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } : { 'cache-control': 's-maxage=31536000', expires: 'Thu, 01 Jan 2099 00:00:00 GMT' };
          const status = Number(asked.get('status') ?? 200);
          // 0.x's files come from an nginx whose own pages say which one it is.
          if (app === 'old' && status >= 400) return void res.writeHead(status, { 'content-type': 'text/html' }).end('<html><center>nginx/1.2.3</center></html>');
          // As the API says it of a limit of its own.
          res.writeHead(status, { 'content-type': 'application/json', ...own, ...(status === 429 ? { 'retry-after': '3456' } : {}) });
          res.end(JSON.stringify({ app, method: req.method, url: req.url, bytes, headers: req.headers }));
        }, Number(asked.get('wait')));
      });
    })
    .listen(Number(port), '0.0.0.0'),
);

http
  .createServer((_req, res) => {
    for (const server of servers) {
      server.close();
      server.closeAllConnections();
    }
    res.end('down\n');
  })
  .listen(5099, '0.0.0.0');
