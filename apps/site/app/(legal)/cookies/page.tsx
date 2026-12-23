////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ReactNode } from 'react';
import { HANDOVER, SESSION_COOKIE, SESSION_DAYS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { GLASS_KEY, THEME_KEY } from '../../../src/appearance';
import { pageMetadata } from '../../../src/seo';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import LegalPage, { EmailLink } from '../../../src/components/LegalPage';
import PageLink from '../../../src/components/PageLink';
import { Section } from '../../../src/components/ReadingPage';
////////////////////////////////////////////////////////////////////////////////////////??

export const metadata = pageMetadata(
  '/cookies',
  'Cookies and browser storage – Eight Mile PDF',
  'The one cookie and the browser storage entries used by Eight Mile PDF.',
);

interface Kept {
  name: string;
  /** Which of the browser's stores it is in. A cookie is in none. */
  store?: string;
  what: ReactNode;
  lasts: string;
}

const HEADS = { name: 'Name', what: 'What it does', lasts: 'How long it lasts' };

const KeptTable = ({ rows }: { rows: readonly Kept[] }) => (
  <table>
    <thead>
      <tr>
        <th>{HEADS.name}</th>
        <th>{HEADS.what}</th>
        <th>{HEADS.lasts}</th>
      </tr>
    </thead>
    <tbody>
      {rows.map(({ name, store, what, lasts }) => (
        <tr key={name}>
          <td data-label={HEADS.name}>
            <code>{name}</code>
            {store && ` (${store.replace(' ', '\u00a0')})`}
          </td>
          <td data-label={HEADS.what}>{what}</td>
          <td data-label={HEADS.lasts}>{lasts}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const COOKIE: Kept = {
  name: SESSION_COOKIE,
  what: 'Keeps you signed in. It holds a random session identifier and is set when you sign in, confirm your email address or reset your password. It is not readable by scripts on the page.',
  lasts: `${SESSION_DAYS} days, or until you sign out or delete your account.`,
};

const STORED: readonly Kept[] = [
  {
    name: THEME_KEY,
    store: 'local storage',
    what: 'The theme, when it is not the light one: dark, or the same as your device. The editor and these pages share it.',
    lasts: "Until you go back to light or clear your browser's site data.",
  },
  {
    name: GLASS_KEY,
    store: 'local storage',
    what: 'How see-through the panels are, when you have made them less so.',
    lasts: "Until you go back to full transparency or clear your browser's site data.",
  },
  {
    name: 'em-pdf-sidebar',
    store: 'local storage',
    what: "That the editor's sidebar is folded.",
    lasts: "Until you unfold it or clear your browser's site data.",
  },
  {
    name: 'em-pdf-signatures',
    store: 'local storage',
    what: 'Pictures of up to six signatures you have placed, so you can use them again. They are not sent to us.',
    lasts: "Until you remove them in the signature dialog or clear your browser's site data.",
  },
  {
    name: 'em-pdf-comment-name',
    store: 'local storage',
    what: 'The name you gave for your comments, so that you are asked once. It is written into the PDF with each comment. It is not sent to us.',
    lasts: "Until you change it or clear your browser's site data.",
  },
  {
    name: 'em-pdf-promo-dismissed',
    store: 'local storage',
    what: 'The time you closed or followed the card about Eight Mile shown after a download, so that it stays away for 14 days.',
    lasts: "Until you clear your browser's site data.",
  },
  {
    name: 'em-pdf-source',
    store: 'session storage',
    what: 'How you arrived: campaign tags in the link you followed and the host name of the referring website. It is written only if there is something to record, and is sent to us only if you create an account.',
    lasts: 'Until you close the tab.',
  },
  {
    name: 'em-pdf-library',
    store: 'IndexedDB',
    what: "The documents you work on: the PDFs and pictures in them, your changes, any comment or reply you have not finished writing, the documents' names, a small picture of the first page and when they were last kept. A document of more than 100 MB is not kept. They are not sent to us.",
    lasts:
      "Until you remove them or clear your browser's site data. When all of them together take more than 300 MB, those you left alone for longest are removed to make room, but never one with changes you have not downloaded. A browser that is short of space may remove them too.",
  },
  {
    name: 'em-pdf-keep-documents',
    store: 'local storage',
    what: 'That you do not want your documents kept in this browser.',
    lasts: "Until you ask for them to be kept again or clear your browser's site data.",
  },
  {
    name: HANDOVER.database,
    store: 'IndexedDB',
    what: 'A file you dropped or chose on one of our pages, with its name and the time, on its way to the editor. It is not sent to us.',
    lasts: `Until the editor has opened it, usually a few seconds. If the editor did not get that far, the copy is deleted the next time you open the editor, once it is ${HANDOVER.maxAgeMs / 60_000} minutes old.`,
  },
];

const CookiesPage = () => (
  <LegalPage title="Cookies and browser storage">
    <p>
      This page lists everything Eight Mile PDF stores in your browser. It sets one cookie of its own, only when you have an account session. It loads no
      analytics or advertising scripts.
    </p>

    <Section title="Cookie">
      <KeptTable rows={[COOKIE]} />
    </Section>

    <Section title="Browser storage">
      <p>
        If you change how the editor looks, it keeps that choice in your browser: light or dark, how see-through its panels are, and whether the sidebar is
        folded. If you drop a file on one of our pages, your browser holds a copy just long enough to open it in the editor, then deletes it. None of this is
        sent to us.
      </p>
      <p>
        The editor keeps the documents you work on in your browser, so that closing the tab does not lose your work. They stay on this device until you remove
        them from the Recent list or clear your site data, and are never sent to us. Password-protected files are not kept.
      </p>
      <p>
        Anybody who uses the same browser can open them, whoever is signed in, so on a shared computer turn off “Keep the documents I work on in this browser”
        under Recent documents, and remove what is there. What you marked to be redacted is still in the kept document, because you can take the mark away
        again. It is not in the file you download.
      </p>
      <KeptTable rows={STORED} />
    </Section>

    <Section title="Cloudflare">
      <p>Traffic to the editor passes through Cloudflare. When we last checked, it set no cookie on the home page.</p>
    </Section>

    <Section title="Controlling them">
      <p>
        You can delete or block cookies and site data in your browser's settings. Without the cookie you cannot stay signed in. If storage is blocked, the
        editor still works but does not keep your documents or remember signatures, the closed card, how you like it to look or how you arrived, and it asks you
        to choose a file again that you dropped on one of our pages.
      </p>
      <p>
        More about the data we keep is in the <PageLink href="/privacy">privacy notice</PageLink>. Questions: <EmailLink />.
      </p>
    </Section>
  </LegalPage>
);

export default CookiesPage;
