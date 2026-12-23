////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Text } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, type Page, type PageText } from '../../document';
import { runCommand } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { pagesSaid } from '../domain/finding';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './AboutScans.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** The numbers of the pages whose text is like this. One that was not read yet is none of them. */
const numbersOf = (pages: readonly Page[], pageText: Record<string, PageText>, isSo: (text: PageText, page: Page) => boolean): number[] =>
  pages.flatMap((page, index) => (pageText[page.id] && isSo(pageText[page.id], page) ? [index + 1] : []));

const one = (numbers: readonly number[], single: string, several: string): string => (numbers.length === 1 ? single : several);

/** Which pages could not be searched, or not for certain, because their words are in a picture. */
export default function AboutScans() {
  const pages = useDocument(s => s.pages);
  const pageText = useDocument(s => s.pageText);
  // A page that was added empty has nothing to be read.
  const unread = numbersOf(pages, pageText, ({ lines }, { source }) => source.kind === 'pdf' && !lines.length);
  const recognised = numbersOf(pages, pageText, ({ lines }) => lines.some(line => line.recognised));

  return (
    <>
      {unread.length > 0 && (
        <div className={classes.scans}>
          <Text size="xs">
            {`${one(unread, 'Page', 'Pages')} ${pagesSaid(unread)} ${one(unread, 'has', 'have')} no text and ${one(unread, 'was', 'were')} not searched. A scan is a picture: look through it yourself.`}
          </Text>
          <Button size="compact-xs" variant="default" onClick={() => runCommand('recognise-text')}>
            Recognise text
          </Button>
        </div>
      )}
      {recognised.length > 0 && (
        <Text size="xs" className={classes.scans}>
          {`The words of ${one(recognised, 'page', 'pages')} ${pagesSaid(recognised)} were recognised in a picture. What was missed or misread there is not found: look through ${one(recognised, 'it', 'them')} yourself.`}
        </Text>
      )}
    </>
  );
}
