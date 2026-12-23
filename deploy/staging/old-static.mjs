// The staging copy's stand-in for the static service of 0.x: the two folders that nginx still sends there until 1.1.0. It
// says who it is, so that a check can tell its answer from the site's.
import http from 'node:http';

const FILES = {
  '/assets/index-0x.js': ['text/javascript', "console.log('from 0.x');\n"],
  '/fonts/0x.woff2': ['font/woff2', 'from 0.x'],
};

http
  .createServer((req, res) => {
    const [type, body] = FILES[new URL(req.url, 'http://old-static').pathname] ?? [];
    res.writeHead(type ? 200 : 404, { 'content-type': type ?? 'text/plain', 'x-served-by': 'old-static' }).end(body ?? 'Not found\n');
  })
  .listen(8080, '0.0.0.0');
process.on('SIGTERM', () => process.exit(0));
