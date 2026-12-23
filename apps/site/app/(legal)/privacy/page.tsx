////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { RESET_LINK_MINUTES, SESSION_DAYS, VERIFY_LINK_HOURS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { COMPANY, ICO_COMPLAINTS_URL } from '../../../src/legal';
import { pageMetadata } from '../../../src/seo';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import LegalPage, { EmailLink } from '../../../src/components/LegalPage';
import PageLink from '../../../src/components/PageLink';
import { Section } from '../../../src/components/ReadingPage';
////////////////////////////////////////////////////////////////////////////////////////??

export const metadata = pageMetadata(
  '/privacy',
  'Privacy notice – Eight Mile PDF',
  'What Eight Mile PDF stores about you, why, for how long, and your rights. Your PDFs are never uploaded.',
);

const BASES: ReadonlyArray<readonly [purpose: string, basis: string]> = [
  [
    'Running your account: signing you in, unlocking downloads, listing your recent downloads, and sending confirmation, password reset, welcome and account deletion emails.',
    'Performance of our contract with you.',
  ],
  [
    'Keeping accounts and the service secure: session records, request logs, limits on repeated attempts, and warning you by email if someone signs up with your address again.',
    'Our legitimate interest in protecting you, the service and ourselves.',
  ],
  ['Understanding which links and websites bring people to sign up.', 'Our legitimate interest in knowing how people find the tool.'],
  [
    'Sending occasional news from Eight Mile about websites and web apps. The box is not ticked for you. To send it we export the addresses of confirmed accounts that opted in, with the opt-in date, signup source, account date and number of downloads.',
    'Your consent. You can withdraw it at any time.',
  ],
];

const PrivacyPage = () => (
  <LegalPage title="Privacy notice">
    <p>
      Your PDF is opened, edited and written by code running in your browser. The document itself is never uploaded to us. An account is needed to download, and
      this notice explains what our server keeps about that account.
    </p>

    <Section title="Who we are">
      <p>
        The controller of your personal data is {COMPANY.name}, trading as {COMPANY.tradingName}, of {COMPANY.location}, registered in {COMPANY.registeredIn}{' '}
        with company number {COMPANY.companyNumber}. Registered office: {COMPANY.registeredOffice}. VAT number {COMPANY.vatNumber}. ICO registration{' '}
        {COMPANY.icoNumber}. Contact us about anything here at <EmailLink />.
      </p>
    </Section>

    <Section title="What stays in your browser">
      <p>
        The contents of your PDFs, including text, images, form answers, signatures and any password you type to open or protect a file, are not sent to us. The
        documents you work on, saved signatures and a few small settings are kept in your browser's own storage, and so is a file you drop on one of our pages,
        until the editor has opened it. Anybody who uses the same browser can open the documents that are kept there. The{' '}
        <PageLink href="/cookies">cookies and storage page</PageLink> lists all of it, and says how to remove it or turn it off. One thing about a document does
        reach us: when you download while signed in, its file name, page count and size.
      </p>
    </Section>

    <Section title="What our server stores">
      <h3>Your account</h3>
      <ul>
        <li>Your email address.</li>
        <li>A bcrypt hash of your password. We do not store the password itself.</li>
        <li>When the account was created and when the email address was confirmed.</li>
        <li>Whether you asked for news from Eight Mile and, if so, when you asked.</li>
        <li>
          Where you came from when you signed up, if known: the campaign tags (utm_source, utm_medium and utm_campaign) in the link you followed and the host
          name of the website that referred you.
        </li>
      </ul>
      <h3>Each time you are signed in</h3>
      <p>
        Signing in, confirming your email address and resetting your password each start a session. For each session we store a hash of the session identifier,
        when it started and when it expires. We do not store which browser it is in or where it was started from.
      </p>
      <h3>Email links</h3>
      <p>
        For confirmation and password reset links we store a hash of the one-time code, which kind of link it is, and when it was created and expires. Using a
        link, or asking for another of its kind, deletes that record.
      </p>
      <h3>Downloads</h3>
      <p>
        For each file you download while signed in with a confirmed address we store its file name, number of pages, size in bytes and the date and time. A file
        name can itself say something personal, so rename the file in the download dialog if you would rather we did not see it. Your recent downloads are shown
        to you in the account menu.
      </p>
      <h3>Limits on repeated attempts</h3>
      <p>
        So that nobody can guess at passwords or flood the service, we count how often each IP address signs up, signs in, records a download or uses the other
        account pages. Wrong passwords are counted by a hash of the email address they were tried for, or by account, and we note when an account was last sent
        an email. Each count is kept for up to about two hours, then deleted.
      </p>
      <h3>Server logs</h3>
      <p>
        The proxy in front of the editor logs your IP address, the request method and path (without anything after a question mark), the response status and
        size, how long it took, the time and your browser description. When a request is refused or fails, its error log can also hold the full address
        requested and the page that referred you. The account service behind it writes down its own faults, not each request.
      </p>
    </Section>

    <Section title="Why we use it, and our lawful basis">
      <table>
        <thead>
          <tr>
            <th>Purpose</th>
            <th>Lawful basis (UK GDPR)</th>
          </tr>
        </thead>
        <tbody>
          {BASES.map(([purpose, basis]) => (
            <tr key={purpose}>
              <td data-label="Purpose">{purpose}</td>
              <td data-label="Lawful basis (UK GDPR)">{basis}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        An email address and password are needed for an account, and an account is needed to download. You can open and edit files without one. The news box is
        optional.
      </p>
      <p>
        Emails from the service carry a short line about Eight Mile. That line, and links in the editor and on these pages to eightmile.co.uk, carry a tag
        saying where the link was placed, which the eightmile.co.uk website can read if you follow it.
      </p>
      <p>
        The link to report a problem or an idea opens GitHub, which has its own privacy policy. We put nothing about you or your document in that link, and what
        you post there is public.
      </p>
    </Section>

    <Section title="Who receives it">
      <p>
        We do not sell your data. The editor and these pages load no analytics or advertising scripts, and their fonts are served from our own site. These
        suppliers process data for us:
      </p>
      <ul>
        <li>
          <strong>netcup</strong> hosts our servers, including the database, in Germany.
        </li>
        <li>
          <strong>Cloudflare</strong> sits in front of the site, so all traffic to it, including your IP address and what you send when you sign up or sign in,
          passes through its network.
        </li>
        <li>
          <strong>Google</strong> holds the encrypted off-site copy of our backups on Google Drive.
        </li>
        <li>An email delivery supplier carries the account emails.</li>
      </ul>
      <p>
        We may also disclose data where the law requires. Germany is covered by the United Kingdom's adequacy regulations. Cloudflare, Google and our email
        supplier may process data elsewhere outside the United Kingdom; ask us what protects it there, or who the email supplier is.
      </p>
    </Section>

    <Section title="How long we keep it">
      <ul>
        <li>Your account and download records: until you delete the account, or ask us to.</li>
        <li>
          Sessions: removed when you sign out. Resetting your password removes all your earlier sessions. Otherwise a session expires after {SESSION_DAYS} days
          and an hourly clean-up removes it.
        </li>
        <li>
          Email links: a confirmation link works for {VERIFY_LINK_HOURS} hours and a password reset link for {RESET_LINK_MINUTES} minutes. The record of one
          that was not used is removed by the hourly clean-up after it expires.
        </li>
        <li>Counts of repeated attempts: up to about two hours.</li>
        <li>
          Request logs: kept for 30 days in our monitoring system. The log files on the server itself are limited in size and overwritten as they fill, so they
          have no fixed period.
        </li>
        <li>
          Backups: the database is backed up daily; backup copies are kept for no longer than one year; an encrypted off-site copy is held on Google Drive.
        </li>
        <li>
          Deleting your account removes your account, sessions, email link records and download records from our database straight away. Copies remain in
          backups until those backups expire.
        </li>
      </ul>
    </Section>

    <Section title="Your choices and rights">
      <p>In the account menu you can:</p>
      <ul>
        <li>switch news from Eight Mile off or on;</li>
        <li>delete your account, after confirming your password.</li>
      </ul>
      <p>
        Under UK data protection law you also have the right to ask for access to your data, to have it corrected or erased, to restrict or object to our use of
        it, to receive it in a portable form, and to withdraw consent you have given. Withdrawing consent does not affect what was done before. Email{' '}
        <EmailLink /> to use any of these rights.
      </p>
      <p>
        If you are unhappy with how we handle your data, please tell us. You also have the right to complain to the Information Commissioner's Office:{' '}
        <a href={ICO_COMPLAINTS_URL} target="_blank" rel="noopener noreferrer">
          ico.org.uk/make-a-complaint
        </a>
        , or {'0303\u00a0123\u00a01113'}.
      </p>
    </Section>

    <Section title="Changes">
      <p>If we change how we handle personal data we will update this page and the date at the top.</p>
    </Section>
  </LegalPage>
);

export default PrivacyPage;
