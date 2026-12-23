'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { HANDOVER, isTask, TASK_PARAM } from '@pdf-editor/contracts';
import { LAYOUT } from '@pdf-editor/tokens';
import { useCallback, useEffect, useEffectEvent, useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { loadLocks, openDocument, useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, STYLE_PANEL, TOOLS_PANEL } from '../application/editorStore';
import { lendDesk, lendFileField, openPdf } from '../application/files';
import { registry } from '../application/registry';
import { beforeReplacing } from '../application/replacing';
import { startTask } from '../application/tasks';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { takeLeftFile } from '../infrastructure/handover';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { isRoomy, useNarrow } from './useNarrow';
import { useWindowEvents } from './useWindowEvents';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Host } from '../application/contracts';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Editor.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Desk, { type DeskHandle } from './Desk';
import HelpDialog from './HelpDialog';
import Hint from './Hint';
import Notices from './Notices';
import Palette from './Palette';
import PasswordPrompt from './PasswordPrompt';
import PhonePanels from './PhonePanels';
import ReplaceDialog from './ReplaceDialog';
import SidePanel from './SidePanel';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
////////////////////////////////////////////////////////////////////////////////////////??

/** Long enough for the first page to be drawn before anything else is asked for. */
const AFTER_OPENING_MS = 2_000;

const mounted = ({ name, Component }: Host) => <Component key={name} />;

/** The editor's frame. It knows no context: what it shows is what they registered. */
const Editor = () => {
  const input = useRef<HTMLInputElement>(null);
  const desk = useRef<DeskHandle>(null);
  const narrow = useNarrow();
  const isOpen = useDocument(s => s.pages.length > 0);

  useWindowEvents();

  // A phone that is turned may be wide enough for the sidebar, and then the tools are no panel.
  useEffect(() => {
    if (!narrow && editor.get().panel === TOOLS_PANEL) editor.get().openPanel(null);
  }, [narrow]);

  // A release takes the files of the one before away. Somebody who asks for a password an hour later has work to lose, so
  // everything that a document may need is here soon after it is opened. If it does not come, the download asks again.
  useEffect(() => {
    if (!isOpen) return undefined;
    const timer = setTimeout(() => void loadLocks().catch(() => undefined), AFTER_OPENING_MS);
    return () => clearTimeout(timer);
  }, [isOpen]);

  const makeRoom = useCallback(() => {
    let room = desk.current?.room() ?? 0;
    // The first document brings the panel with it, when there is room for one beside a page.
    if (!openDocument.get().pages.length && !narrow) {
      if (isRoomy() && !editor.get().panel) editor.get().openPanel(STYLE_PANEL);
      if (editor.get().panel) room -= LAYOUT.panel + LAYOUT.inset;
    }
    return room;
  }, [narrow]);
  useEffect(() => lendDesk(makeRoom), [makeRoom]);

  const open = useCallback((file: File) => void beforeReplacing(() => void openPdf(file, makeRoom())), [makeRoom]);
  const pick = () => input.current?.click();
  const openLeft = useEffectEvent(open);

  useEffect(() => lendFileField(() => input.current?.click()), []);

  // What somebody came for, and the file they dropped on a page of the site.
  useEffect(() => {
    const address = new URL(window.location.href);
    const task = address.searchParams.get(TASK_PARAM);
    if (isTask(task)) startTask(task);
    const isLeft = address.searchParams.has(HANDOVER.param);
    if (isLeft) {
      // First, because a reload must not ask for a file that has been taken.
      address.searchParams.delete(HANDOVER.param);
      window.history.replaceState(window.history.state, '', address);
    }
    void takeLeftFile(isLeft).then(file => {
      if (file) openLeft(file);
      else if (isLeft) editor.get().notify('error', 'Your file did not reach the editor. Choose it again to open it.');
    });
  }, []);

  const { hosts } = registry();
  const overDesk = hosts.filter(({ over }) => over === 'desk');
  const elsewhere = hosts.filter(({ over }) => !over);

  return (
    <div className={classes.frame} data-narrow={narrow || undefined}>
      {!narrow && <Sidebar />}
      <div className={classes.main}>
        <TopBar narrow={narrow} onOpen={pick} />
        <Desk ref={desk} onOpen={open} onPick={pick} />
        {overDesk.map(mounted)}
        {!narrow && <SidePanel />}
        <Hint />
      </div>
      {narrow && <PhonePanels onOpen={pick} />}
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        aria-label="Open a PDF"
        hidden
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) open(file);
        }}
      />
      <Notices />
      <PasswordPrompt />
      <ReplaceDialog />
      <HelpDialog />
      <Palette />
      {elsewhere.map(mounted)}
    </div>
  );
};

export default Editor;
