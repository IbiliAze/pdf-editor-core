////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { render, screen, within } from '@testing-library/react';
import { TASK_PATHS, TASKS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { openPage, textOf } from '../test/pages';
import { codeOf, shippedFiles } from '../test/sources';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { HOME, LANDINGS, TASK_LANDINGS } from './landings';
import { RELEASES } from './releases';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ChangelogPage from '../../app/changelog/page';
////////////////////////////////////////////////////////////////////////////////////////??

describe('the pages a search lands on', () => {
  it('are the home page and one for each task, at its path', () => {
    expect(LANDINGS.map(({ path }) => path)).toEqual(['/', ...TASKS.map(task => TASK_PATHS[task])]);
    expect(LANDINGS.map(({ task }) => task)).toEqual([undefined, ...TASKS]);
  });

  it.each(LANDINGS.map(landing => [landing.path, landing] as const))(
    '%s shows all it has to say, and a search engine the same questions',
    async (path, landing) => {
      const page = await openPage(path);
      const main = textOf(page.querySelector('main')!);
      for (const words of [landing.heading, landing.intro, landing.opening, ...landing.points]) expect(main).toContain(words);
      const asked = [...page.querySelectorAll('main details')].map(details => ({
        question: textOf(details.querySelector('summary')!),
        answer: textOf(details.querySelector('summary + *')!),
      }));
      expect(asked).toEqual(landing.questions);
      const data = [...page.querySelectorAll('script[type="application/ld+json"]')].map(
        ({ textContent }) => JSON.parse(textContent ?? '') as Record<string, never>,
      );
      const faq = data.find(entry => entry['@type'] === 'FAQPage') as unknown as { mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }> };
      expect(faq.mainEntity.map(({ name, acceptedAnswer }) => ({ question: name, answer: acceptedAnswer.text }))).toEqual(landing.questions);
      expect(data.map(entry => entry['@type'])).toEqual(landing === HOME ? ['SoftwareApplication', 'FAQPage'] : ['FAQPage', 'BreadcrumbList']);
    },
  );

  it.each(LANDINGS.map(({ path, task }) => [path, task] as const))(
    '%s opens the editor for what it is about, and leads to all the others',
    async (path, task) => {
      const page = await openPage(path);
      expect(page.querySelector('main .card a')?.getAttribute('href')).toBe(task ? `/app?task=${task}` : '/app');
      const others = [...page.querySelectorAll('main .others a')].map(link => link.getAttribute('href'));
      expect(others).toEqual(LANDINGS.map(landing => landing.path).filter(other => other !== path));
    },
  );

  // A step that names a button which has another name sends its reader looking for it.
  it.each([
    ...['Edit paragraph', 'Add text', 'Sign', 'Redact', 'Find', 'Pages', 'Style', 'Insert PDF', 'Extract', 'Split', 'Download PDF', 'Download'].map(name => [
      name,
      name,
    ]),
    ...['Make the file smaller', 'Kind of file', 'Pictures (JPEG)', 'Pictures (PNG)', 'Plain text', 'Markdown', 'Tables (CSV)'].map(name => [name, name]),
    ...['Recognise text', 'Recognise', 'Comments', 'Highlight', 'Note', 'Form field', 'Crop'].map(name => [name, name]),
    ['Flatten form fields', 'Flatten form fields so they cannot be changed'],
  ])('call “%s” what the editor calls it', (name = '', label = '') => {
    expect(JSON.stringify(TASK_LANDINGS)).toContain(name);
    const words = label.replace(/[()]/g, '\\$&');
    const editor = shippedFiles('client/src').filter(file => new RegExp(`(?:'|"|>|^\\s*)${words}(?:'|"|<|$)`, 'm').test(codeOf(file)));
    expect(editor).not.toEqual([]);
  });
});

describe('what is new', () => {
  it('lists every release, newest first, with what changed in it', () => {
    const versions = RELEASES.map(({ version }) => version);
    expect(versions).toEqual([...versions].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })));
    render(<ChangelogPage />);
    for (const { version, month, summary, parts } of RELEASES) {
      const section = screen.getByRole('heading', { level: 2, name: `Version ${version}` }).parentElement!;
      expect(section).toHaveTextContent(summary);
      expect(section.querySelector('time')).toHaveAttribute('datetime', month);
      expect(within(section).getAllByRole('heading', { level: 3 }).map(textOf)).toEqual(parts.map(({ title }) => title));
      expect(within(section).getAllByRole('listitem').map(textOf)).toEqual(parts.flatMap(({ changes }) => changes));
    }
    // Written as people write it, and there may be several in one month.
    expect(screen.getAllByText('December 2026').map(time => time.getAttribute('datetime'))).toEqual(
      RELEASES.filter(({ month }) => month === '2026-12').map(({ month }) => month),
    );
  });

  it('is told to the people who use the editor, in their words', () => {
    const words = JSON.stringify(RELEASES);
    expect(words).not.toMatch(/\b(?:API|CSP|XSS|CSRF|cookie|header|token|vulnerab|security|exploit|leak|attack|bypass|Next|React|Postgres|MySQL|nginx)/i);
  });

  it('tells whoever redacted with an older version to look again', () => {
    expect(JSON.stringify(RELEASES.find(({ version }) => version === '1.0.0'))).toMatch(/Redact all.*look at those files again/);
  });
});
