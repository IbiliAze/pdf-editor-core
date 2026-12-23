'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconFolder } from '@eightmile/icons/static';
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { leaveFile, refusalOf, UnreadableFileError, type Handover } from '../handover';
import { goTo } from '../navigation';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import button from './Button.module.css';
import styles from './DropZone.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const NEVER = () => () => {};

/** Whether React runs this page already. The server's page, and one without JavaScript, has a plain link to the editor. */
const useIsAlive = (): boolean =>
  useSyncExternalStore(
    NEVER,
    () => true,
    () => false,
  );

const hasFiles = ({ dataTransfer }: DragEvent): boolean => dataTransfer?.types.includes('Files') ?? false;

/**
 * Takes a PDF, chosen or dropped anywhere on the page, and goes on to the editor with it. The file is left in this browser
 * for the editor to pick up (`handover.ts`) and is not sent anywhere.
 */
const DropZone = ({ title, editor, editorWithFile, handover, children }: DropZoneProps) => {
  const isAlive = useIsAlive();
  const [isOver, setIsOver] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const take = async (files: readonly File[]) => {
    if (opening) return;
    const refused = refusalOf(files);
    setRefusal(refused);
    const [file] = files;
    if (refused || !file) return;
    setOpening(file.name);
    try {
      await leaveFile(file, handover);
      goTo(editorWithFile);
    } catch (error) {
      if (!(error instanceof UnreadableFileError)) throw error;
      setOpening(null);
      setRefusal('That file could not be read. If it has moved, find it again and choose it.');
    }
  };

  const onDrop = useEffectEvent((event: DragEvent) => {
    event.preventDefault();
    setIsOver(false);
    void take([...(event.dataTransfer?.files ?? [])]);
  });

  // The whole window takes a file: one that lands beside the zone would otherwise be opened by the browser itself.
  useEffect(() => {
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setIsOver(true);
    };
    const onDragLeave = (event: DragEvent) => {
      if (event.relatedTarget === null) setIsOver(false);
    };
    const onDropped = (event: DragEvent) => {
      if (hasFiles(event)) onDrop(event);
    };
    // The browser keeps the page as it was left, for whoever comes back to it.
    const onPageShow = () => setOpening(null);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDropped);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDropped);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  const look = `${button.button} ${button.primary} ${button.large} ${styles.choose}`;
  const words = (
    <>
      <IconFolder size={20} aria-hidden />
      Open a PDF
    </>
  );

  return (
    <div className={styles.card} data-over={isOver || undefined}>
      <div className={styles.zone}>
        {children}
        <p className={styles.title}>{title}</p>
        {isAlive ? (
          <button type="button" className={look} disabled={opening !== null} onClick={() => input.current?.click()}>
            {words}
          </button>
        ) : (
          <a href={editor} className={look}>
            {words}
          </a>
        )}
        <p role="status" className={styles.hint}>
          {opening ? `Opening ${opening}…` : 'Choose a file, or drop it anywhere on this page. It stays in your browser.'}
        </p>
        {refusal && (
          <p role="alert" className={styles.refusal}>
            {refusal}
          </p>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        aria-label="Choose a PDF"
        hidden
        onChange={event => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) void take(files);
        }}
      />
    </div>
  );
};

interface DropZoneProps {
  title: string;
  /** The editor's address, for a page without JavaScript. */
  editor: string;
  /** The same, telling it that a file waits for it. */
  editorWithFile: string;
  /** Where the file is left for it. */
  handover: Handover;
  /** What is drawn over the words. */
  children: ReactNode;
}

export default DropZone;
