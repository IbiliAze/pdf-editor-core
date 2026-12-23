/**
 * The words the API, the editor and the site share. Plain values only, so anything may import them.
 *
 * A value that is stored (`EMAIL_TOKEN_KINDS`) is never renamed in place: rows hold it.
 */

/** Where people reach Eight Mile PDF. The site's canonical addresses are made on it. */
export const SITE_ORIGIN = 'https://pdf-editor.eightmile.co.uk';

/** Where the editor lives on that host. The public site has everything else. */
export const EDITOR_PATH = '/app';

/** The browser's session cookie: httpOnly, an opaque token whose SHA-256 is all the API keeps. */
export const SESSION_COOKIE = 'em_session';

/** What a link in an email does. */
export const EMAIL_TOKEN_KINDS = ['verify', 'reset'] as const;
export type EmailTokenKind = (typeof EMAIL_TOKEN_KINDS)[number];

/** The page of the editor each kind of link opens, with the token as `?token=`. */
export const EMAIL_LINK_PATHS: Record<EmailTokenKind, string> = { verify: `${EDITOR_PATH}/verify`, reset: `${EDITOR_PATH}/reset` };

/**
 * What somebody came to do. Each has a page of its own on the site, and `EDITOR_PATH?task=<task>` opens the editor ready
 * for it. The words are in links people have shared, so one is never renamed.
 */
export const TASKS = [
  'edit-text',
  'fill-form',
  'sign',
  'redact',
  'merge',
  'compress',
  'convert',
  'ocr',
  'compare',
  'comment',
  'create-form',
  'crop',
] as const;
export type Task = (typeof TASKS)[number];

export const TASK_PATHS: Record<Task, string> = {
  'edit-text': '/edit-pdf-text',
  'fill-form': '/fill-pdf-form',
  sign: '/sign-pdf',
  redact: '/redact-pdf',
  merge: '/merge-pdf',
  compress: '/compress-pdf',
  convert: '/pdf-to-jpg',
  ocr: '/ocr-pdf',
  compare: '/compare-pdf',
  comment: '/annotate-pdf',
  'create-form': '/create-pdf-form',
  crop: '/crop-pdf',
};

/** The query's name for a task. */
export const TASK_PARAM = 'task';

export const isTask = (value: unknown): value is Task => typeof value === 'string' && (TASKS as readonly string[]).includes(value);

/**
 * How a file that is dropped on a page of the site reaches the editor: through IndexedDB, which both share because they are
 * one origin. The site puts it there and opens the editor with `param`; the editor takes it out and deletes it. It never
 * goes over the network. One that is older than `maxAgeMs` was left behind, and is deleted without being opened.
 */
export const HANDOVER = { database: 'em-pdf-handover', store: 'files', key: 'dropped', param: 'dropped', maxAgeMs: 5 * 60_000 } as const;
