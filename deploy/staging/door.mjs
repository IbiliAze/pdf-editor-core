// Publishes a staging copy on the machine it runs on (deploy/staging/up.sh). A container on a sealed Docker network can
// publish no port, so this one stands on that network and on one that can, and passes on bytes without reading them.
//
//   node door.mjs <port>=<host>:<port>…
import net from 'node:net';

for (const way of process.argv.slice(2)) {
  const [, from, host, to] = /^(\d+)=([^:]+):(\d+)$/.exec(way);
  net
    .createServer(caller => {
      const server = net.connect(Number(to), host);
      const close = () => {
        caller.destroy();
        server.destroy();
      };
      caller.on('error', close).on('close', close).pipe(server);
      server.on('error', close).on('close', close).pipe(caller);
    })
    .listen(Number(from), '0.0.0.0');
}
process.on('SIGTERM', () => process.exit(0));
