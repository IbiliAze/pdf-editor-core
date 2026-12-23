////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EDITOR_PATH, EIGHTMILE_SAAS, HANDOVER, SITE_ORIGIN, TASK_PARAM, type Task } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** The public site's own facts: what it is called, where its pages are, and how it leads to the editor. */
export const SITE_NAME = 'Eight Mile PDF';

/** The product's mark, and the smaller one the browser shows in a tab. */
export const LOGO_PATH = '/eight-mile-pdf-logo.png';
export const FAVICON_PATH = '/eight-mile-pdf-favicon.png';

export const HOME_PATH = '/';
export const CHANGELOG_PATH = '/changelog';

/** A page's address as the world knows it, wherever this copy of the site runs. */
export const absoluteUrl = (path: string): string => `${SITE_ORIGIN}${path}`;

/**
 * The link to the studio in the text of the pages. Its campaign is 0.x's word for these pages, so that the figures on the
 * other side go on without a break.
 */
export const EIGHT_MILE_URL = `${EIGHTMILE_SAAS}?utm_source=pdf-editor&utm_medium=app&utm_campaign=landing`;

/** The editor, ready for a task, and told whether a file waits for it. */
export const editorUrl = (task?: Task, { withFile = false } = {}): string => {
  const query = new URLSearchParams();
  if (task) query.set(TASK_PARAM, task);
  if (withFile) query.set(HANDOVER.param, '1');
  return query.size ? `${EDITOR_PATH}?${query}` : EDITOR_PATH;
};

/**
 * Whether an address is the editor's. It is another Next app on the same host, so a link to it is a plain `<a>`, which
 * loads it in full: the router here has no such page.
 */
export const isEditorPath = (href: string): boolean => /^\/app(?:[/?#]|$)/.test(href);
