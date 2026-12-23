////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconMessage } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import { COMMENTS_PANEL, onNamed } from '../markup';
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { forgetComments, selectedKey, showComments, showInList, signAnswers } from './application/comments';
import { commitDrafts, draftsNow, onDrafts, takeDraftsBack } from './application/drafts';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { commentsTouched } from './domain/review';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { withoutComments, writeReview } from './infrastructure/writeReview';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import CommentLayer from './presentation/CommentLayer';
import CommentsField from './presentation/CommentsField';
import CommentsPanel from './presentation/CommentsPanel';
////////////////////////////////////////////////////////////////////////////////////////??

onNamed(signAnswers);

export const review: Contribution = {
  name: 'review',
  panels: [{ id: COMMENTS_PANEL, label: 'Comments', icon: IconMessage, order: 25, Component: CommentsPanel, task: 'comment' }],
  pageLayers: [{ name: 'comments', order: 30, Component: CommentLayer }],
  commands: [
    {
      id: 'show-comments',
      label: 'Show the comments',
      words: 'review notes replies annotations resolve',
      order: 31,
      enabled: () => openDocument.get().pages.length > 0,
      run: showComments,
    },
    {
      id: 'show-comment',
      label: 'Show the comment on the selection',
      words: 'review note reply',
      order: 21,
      enabled: () => selectedKey() !== null,
      run: () => {
        const key = selectedKey();
        if (key) showInList(key);
      },
    },
  ],
  downloadFields: [{ name: 'comments', order: 47, exporters: ['pdf'], Component: CommentsField }],
  exportSteps: [
    { name: 'left-out-comments', at: 'prepare', order: 1, run: withoutComments },
    // After the fields that are written anew, and before the bookmarks and the details.
    { name: 'comments', at: 'finalize', order: 40, run: writeReview },
  ],
  typing: { called: 'a comment or reply that you have not finished', now: draftsNow, onChange: onDrafts, takeBack: takeDraftsBack, commit: commitDrafts },
  editsIn: commentsTouched,
  onDocumentClosed: forgetComments,
};
