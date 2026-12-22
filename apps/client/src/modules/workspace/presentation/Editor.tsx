'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { isTask, TASK_PARAM } from '@pdf-editor/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, useEditor } from '../application/editorStore';
import { openPdf } from '../application/files';
import { registry, toolById } from '../application/registry';
import { startTask } from '../application/tasks';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useWindowEvents } from './useWindowEvents';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import HelpDialog from './HelpDialog';
import PageColumn from './PageColumn';
import PasswordPrompt from './PasswordPrompt';
import Toolbar from './Toolbar';
////////////////////////////////////////////////////////////////////////////////////////??

/** How long a notice stays. */
const NOTICE_MS = 5_000;

/** The editor's frame. It knows no context: what it shows is what they registered. */
const Editor = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const hasDocument = useDocument(s => s.pages.length > 0);
  const loading = useDocument(s => s.loading);
  const notice = useEditor(s => s.notice);
  const tool = useEditor(s => s.tool);
  const openPanel = useEditor(s => s.panel);

  useWindowEvents();

  useEffect(() => {
    const task = new URLSearchParams(window.location.search).get(TASK_PARAM);
    if (isTask(task)) startTask(task);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => editor.set({ notice: null }), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const open = useCallback((file: File) => void openPdf(file, document.documentElement.clientWidth - 24), []);
  const pick = () => inputRef.current?.click();
  const { hosts, panels } = registry();
  const Panel = hasDocument ? panels.find(panel => panel.id === openPanel) : undefined;

  return (
    <div className="app">
      <Toolbar onOpen={pick} onHelp={() => setHelpOpen(true)} />
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        hidden
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) open(file);
        }}
      />
      {hasDocument && <div className="hintbar">{toolById(tool)?.hint}</div>}
      {notice && <div className={`notice ${notice.type}`}>{notice.msg}</div>}
      {loading && <div className="notice info">Loading PDF…</div>}
      <div className="body">
        {Panel?.id === 'pages' && <Panel.Component />}
        <PageColumn onOpen={open} onPick={pick} />
        {Panel && Panel.id !== 'pages' && <Panel.Component />}
      </div>
      <PasswordPrompt />
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {hosts.map(({ name, Component }) => (
        <Component key={name} />
      ))}
    </div>
  );
};

export default Editor;
