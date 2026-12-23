////////////////////////////////////////////////////////////////////////////////////?UTILS
import { COMPANY } from '../../../src/legal';
import { pageMetadata } from '../../../src/seo';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import LegalPage, { EmailLink } from '../../../src/components/LegalPage';
import PageLink from '../../../src/components/PageLink';
import { Section } from '../../../src/components/ReadingPage';
////////////////////////////////////////////////////////////////////////////////////////??

export const metadata = pageMetadata(
  '/terms',
  'Terms of use – Eight Mile PDF',
  'The terms for using Eight Mile PDF, including the limits of its signature and redaction tools.',
);

const TermsPage = () => (
  <LegalPage title="Terms of use">
    <p>
      These terms apply when you use Eight Mile PDF at pdf-editor.eightmile.co.uk, a PDF editor provided free of charge by {COMPANY.name} (company number{' '}
      {COMPANY.companyNumber}, registered in {COMPANY.registeredIn}, registered office {COMPANY.registeredOffice}), trading as {COMPANY.tradingName}. By
      creating an account or using the editor you agree to them. How we handle personal data is explained in the{' '}
      <PageLink href="/privacy">privacy notice</PageLink>.
    </p>

    <Section title="The service">
      <p>
        The editor runs in your browser. Your documents are not uploaded to us, so we hold no copy of them and cannot recover one for you. Edits are lost if you
        close or reload the page without downloading, so keep your original files.
      </p>
      <p>Downloading needs a free account with a confirmed email address. Files you download are marked in their properties as produced by Eight Mile PDF.</p>
    </Section>

    <Section title="Your account">
      <p>
        Sign up with an email address that is yours, keep your password to yourself, and tell us at <EmailLink /> if you think someone else is using your
        account. You can delete your account at any time from the account menu. We may suspend or close an account that is used to break these terms or to harm
        the service.
      </p>
    </Section>

    <Section title="Acceptable use">
      <p>Do not use the editor to:</p>
      <ul>
        <li>forge or falsify documents, or put someone else's signature on a document without their authority;</li>
        <li>break the law or infringe anyone's rights, including by editing documents you have no right to change;</li>
        <li>attack, overload or try to get unauthorised access to the service or other people's accounts.</li>
      </ul>
      <p>You are responsible for the documents you open and create, and for having the right to use them.</p>
    </Section>

    <Section title="Signatures: what they are and are not">
      <ul>
        <li>The Sign tool places a picture of a signature, drawn, typed or uploaded by you, on the page.</li>
        <li>
          It does not apply a digital or cryptographic signature or certificate, does not check who signed, does not record a timestamp or audit trail, and does
          not stop the document being changed afterwards.
        </li>
        <li>
          It is not a qualified electronic signature. Whether a picture of a signature is enough depends on the document, the law that applies and what the
          other party will accept. Some documents need witnessing or a particular kind of signature. Check before relying on it, and use a signing service or
          take legal advice where it matters.
        </li>
        <li>
          Saved signatures stay in your browser's storage, where anyone else using the same browser profile can use them. Remove them in the signature dialog on
          a shared computer.
        </li>
      </ul>
    </Section>

    <Section title="Editing and redaction: limits">
      <ul>
        <li>
          Editing text, adding a box or using whiteout covers the old content. It is still in the file and can be found. Only the Redact tool removes content.
        </li>
        <li>
          Redact turns each marked page into an image with the marked areas blacked out, including form values, edited text and anything you added there before
          drawing the box. The rest of the text on that page stops being selectable or searchable. Something you add after drawing a box sits on top of it and
          stays.
        </li>
        <li>
          A download in which you redacted, removed or extracted pages is written as a new file from the pages you keep. Form fields on it can no longer be
          filled, and bookmarks, links within the document, attachments, comment pop-ups and document properties are left behind. Merging files or adding a
          blank page also writes a new file.
        </li>
        <li>
          Redaction applies only to the areas you mark. It does not find or remove the same information elsewhere, such as on other pages, in the same form
          field shown on another page or in the file name. Find looks only at text the editor can read, so it will not find words inside scanned pages or
          pictures, and it can miss text split across lines.
        </li>
        <li>
          Anything that pages share and that shows on a page you did not redact stays in the file. A font shared with a redacted page can still show which
          characters it was used for.
        </li>
        <li>
          PDF files can be built in unexpected ways. Always check the downloaded file before you share it. Where disclosure would cause serious harm, have the
          result checked with a separate tool or by a specialist.
        </li>
      </ul>
    </Section>

    <Section title="Results and availability">
      <p>
        PDF files vary enormously. Fonts, layout, forms, bookmarks and other features may not be preserved exactly, so check every file you download. The editor
        is provided free and as it is. We do not promise that it will always be available, free of errors or suitable for a particular purpose, and we may
        change or withdraw it.
      </p>
    </Section>

    <Section title="Our responsibility to you">
      <p>
        Nothing in these terms limits liability for death or personal injury caused by negligence, for fraud, or for anything else that cannot be limited by
        law, and nothing affects your legal rights as a consumer. Subject to that, and as far as the law allows, we are not liable for loss or damage arising
        from your use of this free service, including lost or altered documents, content that was not removed, or a signature that is not accepted.
      </p>
    </Section>

    <Section title="Changes and law">
      <p>
        We may update these terms; the date at the top shows when they last changed. They are governed by the law of England and Wales. If you are a consumer
        living elsewhere, you keep any protection your local law gives you that cannot be excluded.
      </p>
    </Section>

    <Section title="Contact">
      <p>
        <EmailLink />
      </p>
    </Section>
  </LegalPage>
);

export default TermsPage;
