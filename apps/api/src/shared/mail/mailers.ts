////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createTransport } from 'nodemailer';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { AppConfig, SmtpServer } from '../../config/app-config';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { MailMessage, Mailer } from '../ports';
////////////////////////////////////////////////////////////////////////////////////////??

/** Well below nodemailer's own, which would hold a stopping server for minutes over a mail server that is down. */
const TIMEOUTS = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 };

/**
 * Any SMTP server. With an account it signs in, and then only over an encrypted connection: a server that does not offer
 * one gets neither the password nor the email.
 */
export class SmtpMailer implements Mailer {
  private readonly transport: ReturnType<typeof createTransport>;

  constructor(
    { host, port, secure, user, pass }: SmtpServer,
    private readonly from: string,
    timeouts = TIMEOUTS,
  ) {
    this.transport = createTransport({ host, port, secure, requireTLS: Boolean(user) && !secure, auth: user ? { user, pass } : undefined, ...timeouts });
  }

  async send({ to, subject, text, html }: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.from, to, subject, text, html });
  }

  /** Connects and signs in as `send` does, and sends nothing. Rejects where `send` would. */
  async check(): Promise<void> {
    await this.transport.verify();
  }
}

/**
 * Prints the email, because without a mail server its link would be out of reach. Straight to the terminal and past the
 * logger, which would take the link's token out. `scripts/parity/api.mjs` reads these lines.
 */
export class ConsoleMailer implements Mailer {
  constructor(private readonly print: (line: string) => void = line => console.log(line)) {}

  async send({ to, subject, text }: MailMessage): Promise<void> {
    this.print(`[mail] to=${to} subject="${subject}" ${text}`);
  }
}

/** Production always has a server, or its settings are refused (`buildAppConfig`), so nothing there is ever printed. */
export const mailerFor = ({ mail }: Pick<AppConfig, 'mail'>): Mailer => (mail.transport === 'smtp' && mail.server ? new SmtpMailer(mail.server, mail.from) : new ConsoleMailer());
