////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { editor, PanelSections } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is true of the whole document rather than of one page. */
const DocumentPanel = () => (
  <aside className="panel">
    <header className="sidebar-head">
      <strong>Document</strong>
      <button className="modal-close" onClick={() => editor.set({ panel: null })} aria-label="Close">
        ×
      </button>
    </header>
    <div className="panel-body">
      <PanelSections panel="document" />
    </div>
  </aside>
);

export default DocumentPanel;
