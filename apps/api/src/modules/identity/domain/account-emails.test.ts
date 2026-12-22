////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EMAIL_CAMPAIGNS } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { alreadyRegisteredEmail, confirmEmail, deletedEmail, linkFor, resetEmail, welcomeEmail, type EmailContent } from './account-emails';
////////////////////////////////////////////////////////////////////////////////////////??

const ORIGIN = 'https://pdf.test';
const link = linkFor(ORIGIN, 'verify', 'a-token_1');
const EMAILS: Record<(typeof EMAIL_CAMPAIGNS)[number], EmailContent> = {
  verify: confirmEmail(link),
  reset: resetEmail(link),
  'already-registered': alreadyRegisteredEmail(link),
  welcome: welcomeEmail(ORIGIN),
  deleted: deletedEmail(),
};

describe('the emails', () => {
  it('link to the pages of the editor', () => {
    expect(link).toBe('https://pdf.test/app/verify?token=a-token_1');
    expect(linkFor(ORIGIN, 'reset', 'x')).toBe('https://pdf.test/app/reset?token=x');
    expect(EMAILS.welcome.text).toContain('https://pdf.test/app\n');
  });

  it.each(EMAIL_CAMPAIGNS)('say who the tool is from, once, with a link of its own campaign: %s', campaign => {
    const { text, html, subject } = EMAILS[campaign];
    expect(subject).toContain('Eight Mile PDF');
    for (const body of [text, html]) expect(body.split(`https://eightmile.co.uk/saas?utm_source=pdf-editor&utm_medium=email&utm_campaign=${campaign}`)).toHaveLength(2);
  });

  it.each(['verify', 'reset', 'already-registered'] as const)('carry the link in the text and on the button and in full below it: %s', campaign => {
    expect(EMAILS[campaign].text).toContain(link);
    expect(EMAILS[campaign].html.split(link)).toHaveLength(3);
  });

  it('are written as the interface is: plainly, and without shouting', () => {
    for (const { subject, text, html } of Object.values(EMAILS)) expect(`${subject}${text}${html}`).not.toContain('!');
  });
});
