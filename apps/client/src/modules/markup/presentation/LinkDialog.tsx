////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument, type EditorElement } from '../../document';
import { removeElements } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useLinkDialog } from '../application/tools';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { LinkElement, LinkTarget } from '../domain/elements';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
////////////////////////////////////////////////////////////////////////////////////////??

/** Asks where the link that was just drawn, or double-clicked, leads. */
export default function LinkDialogHost() {
  const element = useLinkDialog(s => s.link);
  return element && <LinkDialog key={element.id} element={element} onClose={() => useLinkDialog.setState({ link: null })} />;
}

function LinkDialog({ element, onClose }: { element: LinkElement; onClose: () => void }) {
  const pages = useDocument(s => s.pages);
  const [mode, setMode] = useState<'url' | 'page'>(element.target.kind);
  const [url, setUrl] = useState(element.target.kind === 'url' ? element.target.url : '');
  const [pageId, setPageId] = useState(element.target.kind === 'page' ? element.target.pageId : (pages[0]?.id ?? ''));
  const [border, setBorder] = useState(element.border ?? false);

  const save = () => {
    const target: LinkTarget = mode === 'url' ? { kind: 'url', url } : { kind: 'page', pageId };
    openDocument.get().updateElement(element.id, el => ({ ...el, target, border }) as EditorElement);
    onClose();
  };

  const remove = () => {
    removeElements([element.id]);
    onClose();
  };

  return (
    <Modal
      title="Link"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={remove}>
            Remove
          </button>
          <button className="btn primary" onClick={save} disabled={mode === 'url' && !url.trim()}>
            Save
          </button>
        </>
      }
    >
      <div className="tabs">
        <button className={`tab${mode === 'url' ? ' active' : ''}`} onClick={() => setMode('url')}>
          Web address
        </button>
        <button className={`tab${mode === 'page' ? ' active' : ''}`} onClick={() => setMode('page')}>
          Page in this file
        </button>
      </div>

      <div className="auth-form">
        {mode === 'url' ? (
          <label>
            Address
            <input value={url} placeholder="example.com/handbook" onChange={e => setUrl(e.target.value)} />
            <span className="hint">https:// is added when you leave it off.</span>
          </label>
        ) : (
          <label>
            Go to
            <select value={pageId} onChange={e => setPageId(e.target.value)}>
              {pages.map((p, i) => (
                <option key={p.id} value={p.id}>
                  Page {i + 1}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="checkline">
          <input type="checkbox" checked={border} onChange={e => setBorder(e.target.checked)} />
          Show a border around the link
        </label>
      </div>
    </Modal>
  );
}
