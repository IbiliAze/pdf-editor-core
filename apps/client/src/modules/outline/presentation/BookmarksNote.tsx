////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Text } from '@mantine/core';
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { registry, type DownloadFieldProps } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readBookmarks, useBookmarks } from '../application/bookmarks';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { countOf, ownOnly } from '../domain/outline';
////////////////////////////////////////////////////////////////////////////////////////??

/** Says which bookmarks a redacted file does without. It asks nothing. */
const BookmarksNote = ({ pageIds }: DownloadFieldProps) => {
  const elements = useDocument(s => s.elements);
  const bookmarks = useBookmarks();
  const own = countOf(ownOnly(bookmarks));
  useEffect(() => void readBookmarks(), []);

  if (countOf(bookmarks) === own || !registry().picturer?.pages({ elements }, pageIds).length) return null;
  return (
    <Text size="sm" c="dimmed">
      The bookmarks that came with the document are left out, because they may say what you redacted.
      {own > 0 && ' Those you made or renamed here stay.'}
    </Text>
  );
};

export default BookmarksNote;
