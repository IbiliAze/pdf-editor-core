////////////////////////////////////////////////////////////////////////////////////?UTILS
import { RELEASES } from '../../src/content/releases';
import { pageMetadata } from '../../src/seo';
import { CHANGELOG_PATH } from '../../src/site';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ReadingPage, { Section } from '../../src/components/ReadingPage';
import Report from '../../src/components/Report';
////////////////////////////////////////////////////////////////////////////////////////??

export const metadata = pageMetadata(
  CHANGELOG_PATH,
  'What is new – Eight Mile PDF',
  'What has changed in Eight Mile PDF, the free PDF editor that runs in your browser, release by release.',
);

const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const ChangelogPage = () => (
  <ReadingPage title="What is new" under="What has changed in the editor and on these pages, newest first.">
    {RELEASES.map(({ version, month, summary, parts }) => (
      <Section key={version} title={`Version ${version}`}>
        <p>
          <time dateTime={month}>{MONTH.format(new Date(month))}</time>. {summary}
        </p>
        {parts.flatMap(({ title, changes }) => [
          <h3 key={title}>{title}</h3>,
          <ul key={`${title} changes`}>
            {changes.map(change => (
              <li key={change}>{change}</li>
            ))}
          </ul>,
        ])}
      </Section>
    ))}
    <Report lead="Something is wrong, or missing?" />
  </ReadingPage>
);

export default ChangelogPage;
