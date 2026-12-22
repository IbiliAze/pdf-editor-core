////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EDITOR_PATH, EMAIL_LINK_PATHS, RESET_LINK_MINUTES, VERIFY_LINK_HOURS, eightmileEmailUrl, type EmailCampaign, type EmailTokenKind } from '@pdf-editor/contracts';
import { NEUTRALS, SEMANTIC } from '@pdf-editor/tokens';
////////////////////////////////////////////////////////////////////////////////////////??

/** What an email says. The text and the HTML say the same, for whichever of the two a mail program shows. */
export interface EmailContent {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

const INK = NEUTRALS.light;
const BRAND = SEMANTIC.light.brand;
const FONT = '-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif';

/**
 * The tool is free because it introduces people to Eight Mile. Every email says so once, in a footer, with a link of its
 * own campaign. Two lines and no more: these are emails about somebody's account.
 */
const FOOTER = 'Eight Mile PDF is a free tool from Eight Mile. We design websites and build SaaS products for businesses:';

const textWith = (campaign: EmailCampaign, text: string): string => `${text}\n\n${FOOTER} ${eightmileEmailUrl(campaign)}`;

const page = (campaign: EmailCampaign, title: string, inside: string): string => `
<div style="font-family:${FONT};max-width:520px;margin:0 auto;color:${INK.text}">
  <h1 style="font-size:20px;margin:0 0 12px">${title}</h1>${inside}
  <p style="font-size:12px;color:${INK.dim};line-height:1.6;margin:24px 0 0;padding-top:14px;border-top:1px solid ${INK.hairline}">
    ${FOOTER}
    <a href="${eightmileEmailUrl(campaign)}" style="color:${BRAND.ink}">eightmile.co.uk/saas</a>
  </p>
</div>`;

const paragraph = (body: string): string => `
  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">${body}</p>`;

/** A link of ours is an address we made and a token of letters, digits, `-` and `_`, so nothing in it needs escaping. */
const button = (action: string, link: string): string => `
  <p style="margin:0 0 20px">
    <a href="${link}" style="display:inline-block;background:${BRAND.fill};color:${BRAND.onFill};text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:600;font-size:14px">${action}</a>
  </p>
  <p style="font-size:12px;color:${INK.dim};line-height:1.6;margin:0">
    If the button does not work, paste this address into your browser:<br>
    <span style="word-break:break-all">${link}</span>
  </p>`;

/** The page of the editor that a link in an email opens. */
export const linkFor = (appOrigin: string, kind: EmailTokenKind, token: string): string => `${appOrigin}${EMAIL_LINK_PATHS[kind]}?token=${encodeURIComponent(token)}`;

export const confirmEmail = (link: string): EmailContent => ({
  subject: 'Confirm your Eight Mile PDF account',
  text: textWith('verify', `Confirm your email address to download edited PDFs: ${link}\n\nIf you did not sign up, you can ignore this email.`),
  html: page(
    'verify',
    'Confirm your email',
    paragraph(`Confirm your email address and your download will start straight away. The link is good for ${VERIFY_LINK_HOURS} hours. If you did not sign up, you can ignore this email.`) + button('Confirm email', link),
  ),
});

export const resetEmail = (link: string): EmailContent => ({
  subject: 'Reset your Eight Mile PDF password',
  text: textWith('reset', `Reset your password: ${link}`),
  html: page(
    'reset',
    'Reset your password',
    paragraph(`Choose a new password using the link below. It expires in ${RESET_LINK_MINUTES} minutes. If you did not ask for this, you can ignore this email.`) + button('Choose a new password', link),
  ),
});

/** What a sign-up with an address that has an account sends, because the page may not say so. */
export const alreadyRegisteredEmail = (link: string): EmailContent => ({
  subject: 'Your Eight Mile PDF account',
  text: textWith('already-registered', `You already have an account. Sign in, or reset your password: ${link}`),
  html: page(
    'already-registered',
    'You already have an account',
    paragraph('Someone tried to sign up with this address. If it was you, sign in instead. You can reset your password with the link below.') + button('Reset your password', link),
  ),
});

export const welcomeEmail = (appOrigin: string): EmailContent => {
  const editor = `${appOrigin}${EDITOR_PATH}`;
  const what = 'Edit text, fill forms, sign, redact, reorder pages and merge files, all in your browser';
  return {
    subject: 'Your Eight Mile PDF account is ready',
    text: textWith('welcome', `Your email is confirmed and downloads are unlocked. ${what}: ${editor}`),
    html: page('welcome', 'Downloads are unlocked', paragraph(`Your email is confirmed. ${what}. Your PDFs never leave it.`) + button('Open the editor', editor)),
  };
};

export const deletedEmail = (): EmailContent => ({
  subject: 'Your Eight Mile PDF account has been deleted',
  text: textWith('deleted', 'Your Eight Mile PDF account and its download history have been deleted.'),
  html: page(
    'deleted',
    'Your account has been deleted',
    paragraph(
      'Your email address and the record of your downloads have been removed from our database, and you can sign up again at any time. Deleting an account requires its password, so if this was not you, change that password wherever else you use it.',
    ),
  ),
});
