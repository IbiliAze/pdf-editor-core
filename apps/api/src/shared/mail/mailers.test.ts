////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createServer, type AddressInfo, type Socket } from 'node:net';
//////////////////////////////////////////////////////////////////////////////////??CONFIG
import type { SmtpServer } from '../../config/app-config';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { ConsoleMailer, SmtpMailer, mailerFor } from './mailers';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { MailMessage } from '../ports';
////////////////////////////////////////////////////////////////////////////////////////??

const message: MailMessage = { to: 'ada@example.test', subject: 'Confirm your account', text: 'Open https://pdf.test/app/verify?token=abc', html: '<p>Open it</p>' };
const local: SmtpServer = { host: '127.0.0.1', port: 2_525, secure: false, user: undefined, pass: undefined };

describe('which mailer it is', () => {
  it('is the server once there is one, and otherwise prints', () => {
    expect(mailerFor({ mail: { transport: 'smtp', server: local, from: 'a@b.test' } })).toBeInstanceOf(SmtpMailer);
    expect(mailerFor({ mail: { transport: 'smtp', server: undefined, from: 'a@b.test' } })).toBeInstanceOf(ConsoleMailer);
    expect(mailerFor({ mail: { transport: 'json', server: local, from: 'a@b.test' } })).toBeInstanceOf(ConsoleMailer);
  });

  it('prints the link whole, for whoever is signing up on a laptop', async () => {
    const printed = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await new ConsoleMailer().send(message);
    expect(printed.mock.calls).toEqual([['[mail] to=ada@example.test subject="Confirm your account" Open https://pdf.test/app/verify?token=abc']]);
    printed.mockRestore();
  });
});

/** What a mail server hears: a real conversation on a local socket, enough of one for a single message, and with no TLS. */
describe('sending through a server', () => {
  const open: (() => void)[] = [];
  afterEach(() => open.splice(0).forEach(close => close()));

  const listen = async (onSocket: (socket: Socket) => void): Promise<SmtpServer> => {
    const sockets = new Set<Socket>();
    const server = createServer(socket => {
      sockets.add(socket);
      onSocket(socket);
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    open.push(() => {
      for (const socket of sockets) socket.destroy();
      server.close();
    });
    return { ...local, port: (server.address() as AddressInfo).port };
  };

  const heard = { to: [] as string[], auth: '', data: '' };
  const sink = () =>
    listen(socket => {
      Object.assign(heard, { to: [], auth: '', data: '' });
      let buffer = '';
      let reading = false;
      socket.write('220 sink ESMTP\r\n');
      socket.on('data', chunk => {
        buffer += chunk.toString('utf8');
        for (let end = buffer.indexOf(reading ? '\r\n.\r\n' : '\r\n'); end >= 0; end = buffer.indexOf(reading ? '\r\n.\r\n' : '\r\n')) {
          const line = buffer.slice(0, end);
          buffer = buffer.slice(end + (reading ? 5 : 2));
          const verb = reading ? '' : line.slice(0, 4).toUpperCase();
          if (reading) heard.data = line;
          if (verb === 'RCPT') heard.to.push(/<([^>]*)>/.exec(line)?.[1] ?? line);
          if (verb === 'AUTH') heard.auth = line;
          reading = verb === 'DATA';
          socket.write(verb === 'EHLO' ? '250-sink\r\n250 AUTH PLAIN\r\n' : verb === 'AUTH' ? '235 Accepted\r\n' : verb === 'STAR' ? '502 Not here\r\n' : reading ? '354 Go ahead\r\n' : '250 OK\r\n');
        }
      });
    });

  it('sends the text and the HTML from MAIL_FROM to one address', async () => {
    await new SmtpMailer(await sink(), 'Eight Mile PDF <no-reply@pdf.test>').send(message);
    expect(heard.to).toEqual(['ada@example.test']);
    expect(heard.data).toMatch(/^From: "?Eight Mile PDF"? <no-reply@pdf\.test>\r$/m);
    expect(heard.data).toMatch(/^Content-Type: multipart\/alternative/m);
    expect(heard.data).toContain('Content-Type: text/plain');
    expect(heard.data).toContain('<p>Open it</p>');
    expect(heard.auth).toBe('');
  });

  it('signs in over an encrypted connection or not at all, so that nobody on the way reads the password', async () => {
    const account = { user: 'sender@example.test', pass: 'app'.repeat(4) };
    // This server offers no STARTTLS, as one looks when somebody in between has taken the offer out.
    await expect(new SmtpMailer({ ...(await sink()), ...account }, 'a@b.test').send(message)).rejects.toThrow(/STARTTLS/i);
    expect([heard.auth, heard.to]).toEqual(['', []]);
    expect(new SmtpMailer({ ...local, port: 465, secure: true, ...account }, 'a@b.test')['transport'].options).toMatchObject({ secure: true, auth: account });
  });

  it('can be asked whether it would, without sending anything', async () => {
    await new SmtpMailer(await sink(), 'a@b.test').check();
    expect([heard.to, heard.data]).toEqual([[], '']);
    await expect(new SmtpMailer({ ...(await sink()), user: 'sender@example.test', pass: 'app'.repeat(4) }, 'a@b.test').check()).rejects.toThrow(/STARTTLS/i);
    expect(heard.auth).toBe('');
  });

  it('gives up on a server that never answers', async () => {
    const silent = await listen(() => undefined);
    const hasty = new SmtpMailer(silent, 'a@b.test', { connectionTimeout: 200, greetingTimeout: 200, socketTimeout: 200 });
    await expect(hasty.send(message)).rejects.toThrow();
    await expect(hasty.check()).rejects.toThrow();
  });
});
