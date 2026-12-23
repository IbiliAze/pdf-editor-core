////////////////////////////////////////////////////////////////////////////////////?INFRA
import { SmtpMailer } from '../shared/mail/mailers';
import { runMailCheck } from './commands';
import { runCommand } from './run-command';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { MAILER } from '../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////////??

runCommand((argv, io, ctx) =>
  runMailCheck(argv, io, async () => {
    const mailer = ctx.get<unknown>(MAILER);
    if (!(mailer instanceof SmtpMailer)) throw Object.assign(new Error('There is no mail server to ask.'), { code: 'SMTP_HOST is not set' });
    await mailer.check();
  }),
);
