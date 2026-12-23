/**
 * Every link to the parent site, tagged with where it stood, so each placement shows up as its own campaign in
 * eightmile.co.uk's own figures. That is the whole of the measurement: no tracking script is added anywhere.
 */
export const EIGHTMILE_HOME = 'https://eightmile.co.uk';
export const EIGHTMILE_SAAS = 'https://eightmile.co.uk/saas';

/** Where a link stands in the editor or on the site. */
export const PLACEMENTS = ['brand', 'header', 'empty-state', 'help', 'post-download', 'account', 'footer'] as const;
export type Placement = (typeof PLACEMENTS)[number];

/** Which email a link stands in. */
export const EMAIL_CAMPAIGNS = ['verify', 'reset', 'already-registered', 'welcome', 'deleted'] as const;
export type EmailCampaign = (typeof EMAIL_CAMPAIGNS)[number];

const tagged = (base: string, medium: 'app' | 'email', campaign: string): string => `${base}?utm_source=pdf-editor&utm_medium=${medium}&utm_campaign=${campaign}`;

export const eightmileUrl = (placement: Placement, base: typeof EIGHTMILE_HOME | typeof EIGHTMILE_SAAS = EIGHTMILE_SAAS): string => tagged(base, 'app', placement);

export const eightmileEmailUrl = (campaign: EmailCampaign): string => tagged(EIGHTMILE_SAAS, 'email', campaign);

/**
 * Where a problem or an idea is written down: GitHub, which asks which of the two it is (`.github/ISSUE_TEMPLATE`). It is
 * public, so the address carries nothing of whoever follows it or of their document.
 */
export const REPORT_URL = 'https://github.com/IbiliAze/pdf-editor-core/issues/new/choose';

/** The legal pages of the site, for the editor and the site to link to. */
export const LEGAL_PAGES = [
  { path: '/privacy', label: 'Privacy' },
  { path: '/terms', label: 'Terms' },
  { path: '/cookies', label: 'Cookies' },
] as const;
