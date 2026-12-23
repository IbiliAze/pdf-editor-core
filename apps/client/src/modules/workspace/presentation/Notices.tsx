////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { notifications } from '@mantine/notifications';
import { IconAlertTriangle, IconCheck, IconInfoCircle } from '@eightmile/icons/dynamic';
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, useEditor, type Notice } from '../application/editorStore';
////////////////////////////////////////////////////////////////////////////////////////??

/** An error says what to do next, which takes longer to read. */
const SHOWN_MS: Record<Notice['type'], number> = { error: 10_000, success: 5_000, info: 5_000 };
const COLOUR: Record<Notice['type'], string> = { error: 'negative', success: 'positive', info: 'accent' };
const ICON = { error: IconAlertTriangle, success: IconCheck, info: IconInfoCircle } satisfies Record<Notice['type'], unknown>;

/** Shows what the editor has to say, one thing at a time. The newest takes the place of the one before. */
const Notices = () => {
  const notice = useEditor(s => s.notice);

  useEffect(() => {
    if (!notice) return;
    const Icon = ICON[notice.type];
    const gone = () => editor.set(s => (s.notice === notice ? { notice: null } : s));
    const id = notifications.show({
      message: notice.msg,
      color: COLOUR[notice.type],
      icon: <Icon size={18} aria-hidden />,
      autoClose: false,
      closeButtonProps: { 'aria-label': 'Close' },
      onClose: gone,
    });
    const timer = setTimeout(gone, SHOWN_MS[notice.type]);
    return () => {
      clearTimeout(timer);
      notifications.hide(id);
    };
  }, [notice]);

  return null;
};

export default Notices;
