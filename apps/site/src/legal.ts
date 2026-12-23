/**
 * The facts the legal pages and the footer print, in one place, so that every page says the same. `legal.test.ts` holds
 * them, and the sentences around them, to what the code does. A change here, or to a legal page's words, is a change to the
 * policies: move `LEGAL_LAST_UPDATED` with it.
 */

/** Eight Mile, as confirmed by the owner. */
export const COMPANY = {
  name: 'Eight Mile Ltd',
  tradingName: 'Eight Mile',
  companyNumber: '15938227',
  registeredIn: 'England and Wales',
  registeredOffice: '4 Dereham Road, IG11 9HA, United Kingdom',
  location: 'London, United Kingdom',
  vatNumber: '524 5402 16',
  icoNumber: 'ZB918835',
  email: 'info@eightmile.co.uk',
} as const;

/** The Information Commissioner's Office, the UK regulator a complaint goes to. */
export const ICO_COMPLAINTS_URL = 'https://ico.org.uk/make-a-complaint/';

/** Move with every change to the wording of a legal page. */
export const LEGAL_LAST_UPDATED = '23 December 2026';

/** The same day, for a machine. */
export const LEGAL_LAST_UPDATED_ISO = '2026-12-23';
