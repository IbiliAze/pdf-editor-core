////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { NativeSelect, Text } from '@mantine/core';
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { filePageOf, removedCommentsOn, useDocument } from '../../document';
import type { DownloadFieldProps, ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readAllComments, useConversations, useRedactions } from '../application/comments';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isAnswered } from '../domain/review';
////////////////////////////////////////////////////////////////////////////////////////??

type Kept = NonNullable<ExportOptions['comments']>;

const LABELS: Record<Kept, string> = {
  all: 'Keep all of them',
  own: 'Keep only what was said here',
  none: 'Leave all of them out',
};

const ABOUT: Record<Kept, string> = {
  all: 'The comments that came with the document may say what you redacted. Read them before you share the file.',
  own: 'The comments and attached files that came with the document are left out, because they may say what you redacted.',
  none: 'Notes and attached files are left out, and what was said about a highlight or another mark. The marks themselves stay.',
};

/** Which comments go into the file. It is asked only when there are any. */
const CommentsField = ({ options: { comments }, change, pageIds }: DownloadFieldProps) => {
  const pages = useDocument(s => s.pages);
  const parts = useDocument(s => s.parts);
  const redactions = useRedactions();
  const conversations = useConversations();
  useEffect(() => void readAllComments(), []);

  const here = conversations.filter(({ pageId }) => pageIds.includes(pageId));
  const isFromFile = here.some(one => one.isFromFile);
  if (!here.length) return null;

  // Nothing of the original goes into a file once something is redacted, on whatever page, unless somebody asks for it.
  const isRedacted = redactions.pages.size > 0 && isFromFile;
  const choices: Kept[] = isRedacted ? ['own', 'all', 'none'] : ['all', 'none'];
  const [atFirst] = choices;
  const kept = comments && choices.includes(comments) ? comments : atFirst;
  const isLost = here.some(one => one.isFromFile && redactions.pages.has(one.pageId));
  const isAnswerLost = pages.some(
    page => pageIds.includes(page.id) && redactions.pages.has(page.id) && isAnswered(parts.review?.[filePageOf(page)], removedCommentsOn(page, parts)),
  );
  const isCovered = here.some(({ elementId }) => elementId !== undefined && redactions.covered.has(elementId));
  const about = [
    (isRedacted || kept === 'none') && ABOUT[kept],
    isLost && kept === 'all' && 'Those that came with a redacted page are left out in any case.',
    isAnswerLost && kept !== 'none' && 'What you said to the comments of a redacted page is left out with them.',
    isCovered && kept !== 'none' && 'What you wrote in a comment that lies under a redaction is left out.',
  ].filter(Boolean);
  return (
    <>
      <NativeSelect
        label="Comments"
        data={choices.map(value => ({ value, label: LABELS[value] }))}
        value={kept}
        onChange={event => change({ comments: event.currentTarget.value === atFirst ? undefined : (event.currentTarget.value as Kept) })}
      />
      {about.length > 0 && (
        <Text size="sm" c="dimmed">
          {about.join(' ')}
        </Text>
      )}
    </>
  );
};

export default CommentsField;
