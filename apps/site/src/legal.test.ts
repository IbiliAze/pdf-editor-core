////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createHash } from 'node:crypto';
import { HANDOVER, LEGAL_PAGES, ROUTES, SESSION_COOKIE, type ApiRoute } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { LEGAL_PATHS, openPage, textOf } from './test/pages';
import { codeOf, shippedFiles, sourceOf } from './test/sources';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { COMPANY, LEGAL_LAST_UPDATED, LEGAL_LAST_UPDATED_ISO } from './legal';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The legal pages say what the service does, so they are held to the code that does it: the contract's values where it has
 * them, and the source of the editor and the API, read as text, where it does not. A failure here means that a page and the
 * code disagree: find out which is right, and change the other.
 */
const pages: Record<string, Document> = {};
beforeAll(async () => {
  for (const path of LEGAL_PATHS) pages[path] = await openPage(path);
});

const page = (path: string): Document => pages[path]!;
const said = (path: string): string => textOf(page(path).querySelector('main')!);

/** What a page says under one of its headings, up to the next. */
const under = (path: string, heading: string): string => {
  const start = [...page(path).querySelectorAll('main :is(h2, h3)')].find(element => textOf(element) === heading);
  if (!start) throw new Error(`${path} has no heading “${heading}”`);
  const words: string[] = [];
  for (let next = start.nextElementSibling; next && !/^H[23]$/.test(next.tagName); next = next.nextElementSibling) words.push(textOf(next));
  return words.join(' ');
};

/** The rows of the cookies page's tables: the name, its store, what it does and how long it lasts. */
const kept = (): Record<string, { store: string; what: string; lasts: string }> =>
  Object.fromEntries(
    [...page('/cookies').querySelectorAll('tbody tr')].map(row => {
      const [name, what, lasts] = [...row.querySelectorAll('td')];
      return [textOf(name!.querySelector('code')!), { store: textOf(name!).replace(/^\S+ ?/, ''), what: textOf(what!), lasts: textOf(lasts!) }];
    }),
  );

describe('the cookies page', () => {
  it('names the one cookie the API sets, and says what is in it and how long it lasts', () => {
    const api = shippedFiles('api/src');
    expect(api.length).toBeGreaterThan(50);
    expect(api.filter(file => /\bsetCookie\(|set-cookie/i.test(codeOf(file)))).toEqual(['api/src/modules/identity/presentation/cookies.ts']);
    const cookies = codeOf('api/src/modules/identity/presentation/cookies.ts');
    expect(cookies.match(/setCookie\(\w+/g)).toEqual(['setCookie(SESSION_COOKIE']);
    expect(cookies).toContain('httpOnly: true');

    const cookie = kept()[SESSION_COOKIE];
    expect(cookie?.what).toContain('It holds a random session identifier');
    expect(cookie?.what).toContain('It is not readable by scripts on the page.');
    expect(cookie?.lasts).toBe('30 days, or until you sign out or delete your account.');
    expect(sourceOf('api/src/config/app-config.ts')).toContain('SESSION_TTL_DAYS: whole(1, 365, SESSION_DAYS)');
  });

  /** Each name that is kept, the store it is in, and the file that keeps it. */
  const STORED: Record<string, { store: string; files: string[] }> = {
    'em-pdf-theme': { store: '(local storage)', files: ['client/src/theme/appearance.ts', 'site/src/appearance.ts'] },
    'em-pdf-glass': { store: '(local storage)', files: ['client/src/theme/appearance.ts', 'site/src/appearance.ts'] },
    'em-pdf-sidebar': { store: '(local storage)', files: ['client/src/theme/appearance.ts'] },
    'em-pdf-signatures': { store: '(local storage)', files: ['client/src/modules/markup/infrastructure/signatureStorage.ts'] },
    'em-pdf-comment-name': { store: '(local storage)', files: ['client/src/modules/markup/infrastructure/commentName.ts'] },
    'em-pdf-promo-dismissed': { store: '(local storage)', files: ['client/src/modules/export/infrastructure/promoStorage.ts'] },
    'em-pdf-source': { store: '(session storage)', files: ['client/src/modules/account/infrastructure/sourceStorage.ts', 'site/src/source.ts'] },
    'em-pdf-library': { store: '(IndexedDB)', files: ['client/src/modules/library/infrastructure/libraryDb.ts'] },
    'em-pdf-keep-documents': { store: '(local storage)', files: ['client/src/modules/library/infrastructure/choice.ts'] },
    // Its name is the contracts', because the two apps share it.
    [HANDOVER.database]: { store: '(IndexedDB)', files: ['client/src/modules/workspace/infrastructure/handover.ts', 'site/src/handover.ts'] },
  };

  it('names all that the editor and these pages keep in the browser, and nothing else', () => {
    expect(Object.fromEntries(Object.entries(kept()).map(([name, { store }]) => [name, store]))).toEqual({
      [SESSION_COOKIE]: '',
      ...Object.fromEntries(Object.entries(STORED).map(([name, { store }]) => [name, store])),
    });

    // But for the page itself, which names every store there is.
    const files = shippedFiles('client/src', 'client/app', 'site/src', 'site/app').filter(file => file !== 'site/app/(legal)/cookies/page.tsx');
    expect(files.length).toBeGreaterThan(100);
    // With no word boundary and in any case, so that a library's `useLocalStorage` counts too.
    const keeps = files.filter(file => /localStorage|sessionStorage|indexedDB|cookieStore|document\.cookie|\bcaches\.|serviceWorker/i.test(codeOf(file)));
    // The client's root layout hands Mantine the theme's key, and keeps nothing itself.
    expect(keeps.filter(file => file !== 'client/app/layout.tsx').sort()).toEqual([...new Set(Object.values(STORED).flatMap(({ files: own }) => own))].sort());
    expect(
      codeOf('client/app/layout.tsx')
        .match(/.*localStorage.*/gi)
        ?.map(line => line.trim()),
    ).toEqual([expect.stringContaining('localStorageKey={SCHEME_KEY}')]);

    const named = Object.fromEntries(keeps.map(file => [file, [...codeOf(file).matchAll(/'(em-pdf-[\w-]+)'/g)].map(([, name = '']) => name)]));
    for (const [name, { files: own }] of Object.entries(STORED)) {
      for (const file of own) {
        if (name === HANDOVER.database) expect(codeOf(file), file).toMatch(/indexedDB\.open\((?:HANDOVER\.)?database\)/);
        else expect(named[file], file).toContain(name);
      }
    }
    expect(
      Object.values(named)
        .flat()
        .filter(name => !(name in STORED)),
    ).toEqual([]);
  });

  it('says how much and how long, as the code has it', () => {
    expect(kept()['em-pdf-signatures']?.what).toContain('Pictures of up to six signatures');
    expect(codeOf('client/src/modules/markup/infrastructure/signatureStorage.ts')).toContain('const LIMIT = 6;');
    expect(kept()['em-pdf-promo-dismissed']?.what).toContain('so that it stays away for 14 days');
    expect(codeOf('client/src/modules/export/domain/promo.ts')).toContain('const QUIET_DAYS = 14;');
    expect(kept()[HANDOVER.database]?.lasts).toContain('once it is 5 minutes old');
    expect(HANDOVER.maxAgeMs).toBe(5 * 60_000);
    expect(kept()['em-pdf-library']?.what).toContain('A document of more than 100 MB is not kept.');
    // What is typed and not posted is no change of the document yet, and is kept with it.
    expect(kept()['em-pdf-library']?.what).toContain('your changes, any comment or reply you have not finished writing,');
    expect(codeOf('client/src/modules/library/domain/record.ts')).toContain('typed?:');
    expect(kept()['em-pdf-library']?.lasts).toContain(
      'When all of them together take more than 300 MB, those you left alone for longest are removed to make room, but never one with changes you have not downloaded.',
    );
    const limits = codeOf('client/src/modules/library/domain/limits.ts');
    expect(limits).toContain('LARGEST_MB = 100;');
    expect(limits).toContain('ROOM_MB = 300;');
  });

  // As the owner approved it, word for word.
  it('says of the look and of a dropped file what was agreed', () => {
    expect(under('/cookies', 'Browser storage')).toContain(
      'If you change how the editor looks, it keeps that choice in your browser: light or dark, how see-through its panels are, and whether the sidebar is folded. If you drop a file on one of our pages, your browser holds a copy just long enough to open it in the editor, then deletes it. None of this is sent to us.',
    );
  });

  // The first three sentences as the owner approved them, word for word.
  it('says of the documents that are kept what was agreed, and what somebody has to know who shares a browser', () => {
    const words = under('/cookies', 'Browser storage');
    expect(words).toContain(
      'The editor keeps the documents you work on in your browser, so that closing the tab does not lose your work. They stay on this device until you remove them from the Recent list or clear your site data, and are never sent to us. Password-protected files are not kept.',
    );
    expect(words).toContain('Anybody who uses the same browser can open them, whoever is signed in');
    expect(words).toContain(
      'What you marked to be redacted is still in the kept document, because you can take the mark away again. It is not in the file you download.',
    );
  });
});

/** The API's tables and their columns, as its schema names them. */
const SCHEMA: Record<string, string[]> = Object.fromEntries(
  shippedFiles('api/src/db/schema')
    .flatMap(file => [...codeOf(file).matchAll(/pgTable\(\s*'(\w+)',\s*\{(.*?)\n\s*\}[,)]/gs)])
    .map(([, table = '', columns = '']) => [table, [...columns.matchAll(/^\s*(\w+): /gm)].map(([, column = '']) => column)]),
);

/**
 * Where the notice speaks of each table, and the words that tell a reader of each of its columns. `null` is a column that
 * says nothing more of a person: an id, or what follows from a column that is told.
 */
const TOLD: Record<string, { heading: string; columns: Record<string, string | null> }> = {
  users: {
    heading: 'Your account',
    columns: {
      id: null,
      email: 'Your email address.',
      passwordHash: 'A bcrypt hash of your password. We do not store the password itself.',
      verifiedAt: 'when the email address was confirmed',
      createdAt: 'When the account was created',
    },
  },
  lead_profiles: {
    heading: 'Your account',
    columns: {
      userId: null,
      optedInAt: 'Whether you asked for news from Eight Mile and, if so, when you asked.',
      signupSource:
        'Where you came from when you signed up, if known: the campaign tags (utm_source, utm_medium and utm_campaign) in the link you followed and the host name of the website that referred you.',
    },
  },
  sessions: {
    heading: 'Each time you are signed in',
    columns: { id: null, userId: null, tokenHash: 'a hash of the session identifier', createdAt: 'when it started', expiresAt: 'when it expires' },
  },
  email_tokens: {
    heading: 'Email links',
    columns: {
      id: null,
      userId: null,
      kind: 'which kind of link it is',
      tokenHash: 'a hash of the one-time code',
      createdAt: 'when it was created',
      expiresAt: 'and expires',
    },
  },
  downloads: {
    heading: 'Downloads',
    columns: {
      id: null,
      userId: null,
      filename: 'its file name',
      pageCount: 'number of pages',
      byteSize: 'size in bytes',
      createdAt: 'the date and time',
    },
  },
  attempt_counters: {
    heading: 'Limits on repeated attempts',
    columns: {
      key: 'Wrong passwords are counted by a hash of the email address they were tried for, or by account',
      count: 'we count how often each IP address',
      windowStartedAt: null,
    },
  },
};

describe('the privacy notice', () => {
  it('knows of every table and column there is', () => {
    expect(Object.fromEntries(Object.entries(SCHEMA).map(([table, columns]) => [table, [...columns].sort()]))).toEqual(
      Object.fromEntries(Object.entries(TOLD).map(([table, { columns }]) => [table, Object.keys(columns).sort()])),
    );
  });

  it.each(Object.entries(TOLD))('tells a reader what is in %s', (_table, { heading, columns }) => {
    const words = under('/privacy', heading);
    expect(Object.values(columns).filter(told => told !== null && !words.includes(told))).toEqual([]);
  });

  it('says that nothing is kept of the browser that signs in, or of where it is', () => {
    expect(under('/privacy', 'Each time you are signed in')).toContain('We do not store which browser it is in or where it was started from.');
    expect(SCHEMA.sessions).toEqual(['id', 'userId', 'tokenHash', 'createdAt', 'expiresAt']);
  });

  it('says what one count is about, and that it is gone after about two hours', () => {
    const limits = under('/privacy', 'Limits on repeated attempts');
    // The longest window there is, and then until the next sweep.
    const longest = Math.max(...Object.values<ApiRoute>(ROUTES).map(route => route.limit?.minutes ?? 0));
    expect(codeOf('api/src/shared/sweep-cron.ts')).toContain('SWEEP_EVERY_MS = 60 * 60_000;');
    expect(longest + 60).toBe(120);
    expect(limits).toContain('Each count is kept for up to about two hours, then deleted.');
    expect(under('/privacy', 'How long we keep it')).toContain('Counts of repeated attempts: up to about two hours.');
    const credentials = codeOf('api/src/modules/identity/domain/credentials.ts');
    expect(credentials).toContain('`login:${sha256Hex(email)}`');
    expect(credentials).toContain('`route:${name}:${ip');
  });

  it('says how long a session and a link last', () => {
    const lasts = under('/privacy', 'How long we keep it');
    expect(lasts).toContain('Otherwise a session expires after 30 days and an hourly clean-up removes it.');
    expect(lasts).toContain('a confirmation link works for 24 hours and a password reset link for 60 minutes.');
  });

  // The proxy's own words: a name for each thing a line of its log holds, in the order the notice gives them.
  it('says what the proxy writes down of a request, which leaves out what follows a question mark', () => {
    const logs = under('/privacy', 'Server logs');
    const [format = ''] = sourceOf('../deploy/nginx/pdf-editor.conf').match(/^log_format .*;$/m) ?? [];
    expect([...format.matchAll(/\$(\w+)/g)].map(([, name]) => name)).toEqual([
      'remote_addr',
      'time_local',
      'request_method',
      'uri',
      'server_protocol',
      'status',
      'body_bytes_sent',
      'request_time',
      'http_user_agent',
    ]);
    expect(logs).toContain(
      'logs your IP address, the request method and path (without anything after a question mark), the response status and size, how long it took, the time and your browser description.',
    );
  });

  it('says what a document leaves behind on the server, which is all the API is told of one', () => {
    expect(under('/privacy', 'What stays in your browser')).toContain(
      'One thing about a document does reach us: when you download while signed in, its file name, page count and size.',
    );
    expect(Object.keys(TOLD.downloads!.columns)).toEqual(['id', 'userId', 'filename', 'pageCount', 'byteSize', 'createdAt']);
  });
});

// Nothing in the repository can confirm these: the owner did. So they are written out here as well, and a slip is caught.
describe('what only the owner can confirm', () => {
  it('is who the company is, the same on every page that says so', () => {
    for (const path of LEGAL_PATHS) {
      expect(said(path), path).toContain(
        'Eight Mile PDF is provided by Eight Mile Ltd, trading as Eight Mile, London, United Kingdom. Registered in England and Wales, company number 15938227. Registered office: 4 Dereham Road, IG11 9HA, United Kingdom. VAT number 524 5402 16. ICO registration ZB918835. info@eightmile.co.uk',
      );
      expect(page(path).querySelector(`main a[href="mailto:${COMPANY.email}"]`), path).not.toBeNull();
    }
  });

  it('is where the site runs, who processes the data, and how long logs and backups last', () => {
    const receives = under('/privacy', 'Who receives it');
    expect(receives).toContain('netcup hosts our servers, including the database, in Germany.');
    expect(receives).toContain('Google holds the encrypted off-site copy of our backups on Google Drive.');
    const lasts = under('/privacy', 'How long we keep it');
    expect(lasts).toContain('Request logs: kept for 30 days in our monitoring system.');
    expect(lasts).toContain('backup copies are kept for no longer than one year');
  });
});

describe('the legal pages', () => {
  it('are the ones the contracts name, which the editor links to', () => {
    expect(LEGAL_PAGES.map(({ path }) => path).sort()).toEqual([...LEGAL_PATHS].sort());
  });

  /**
   * The words of the three pages changed: put the day of the change in `LEGAL_LAST_UPDATED` and `LEGAL_LAST_UPDATED_ISO`,
   * and then the day and the new digest here.
   */
  it('have a date that moves with their words', () => {
    const words = LEGAL_PATHS.map(said).join('\n');
    expect({ updated: LEGAL_LAST_UPDATED, digest: createHash('sha256').update(words).digest('hex').slice(0, 16) }).toEqual({
      updated: '23 December 2026',
      digest: 'fb989eb8cee449f3',
    });
    expect(new Date(LEGAL_LAST_UPDATED_ISO).toLocaleDateString('en-GB', { dateStyle: 'long' })).toBe(LEGAL_LAST_UPDATED);
    for (const path of LEGAL_PATHS) expect(textOf(page(path).querySelector('main time')!)).toBe(LEGAL_LAST_UPDATED);
  });
});
