////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EIGHTMILE_HOME, eightmileUrl } from '@pdf-editor/contracts';
import { useShallow } from 'zustand/react/shallow';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { clamp, FAMILIES, familyLabel, useDocument, type FontFamily } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { runCommand } from '../application/commands';
import { editor, useEditor } from '../application/editorStore';
import { commitSession, redo, undo } from '../application/elements';
import { registry } from '../application/registry';
import { applyStyle, shownStyle } from '../application/style';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { PanelDef, ToolDef, ToolGroup } from '../application/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

const GROUP_ORDER: ToolGroup[] = ['text', 'insert', 'annotate', 'page'];

/** Compared by its values: it is made anew on every change of either store. */
const useShownStyle = () => {
  const { pageText, elements } = useDocument(useShallow(s => ({ pageText: s.pageText, elements: s.elements })));
  return useEditor(useShallow(s => shownStyle(s, { pageText, elements })));
};

const counted = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

const useDocumentLabel = () =>
  useDocument(s => (s.pages.length ? `${s.fileName || 'Untitled'} · ${counted(s.pages.length, 'page')} · ${counted(s.elements.length, 'edit')}` : null));

export default function Toolbar({ onOpen, onHelp }: { onOpen: () => void; onHelp: () => void }) {
  const hasDoc = useDocument(s => s.pages.length > 0);
  const canUndo = useDocument(s => s.past.length > 0);
  const canRedo = useDocument(s => s.future.length > 0);
  const { tool, setTool, zoom, zoomStep, fitMode, panel, togglePanel } = useEditor();
  const style = useShownStyle();
  const label = useDocumentLabel();
  const { tools, panels, barItems } = registry();

  const groups = new Map<ToolGroup, ToolDef[]>();
  for (const t of tools) {
    const list = groups.get(t.group);
    if (list) list.push(t);
    else groups.set(t.group, [t]);
  }

  const selectTool = (id: string) => {
    commitSession();
    setTool(id);
  };

  const panelButton = (def: PanelDef) => (
    <button key={def.id} className={`btn${panel === def.id ? ' active' : ''}`} disabled={!hasDoc} title={def.title} onClick={() => togglePanel(def.id)}>
      {def.label}
    </button>
  );

  return (
    <header className="toolbar">
      <div className="toolbar-row">
        <a className="brand" href={eightmileUrl('brand', EIGHTMILE_HOME)} target="_blank" rel="noopener">
          <span className="brand-mark">
            <img src="/app/eight-mile-pdf-logo.png" alt="" />
          </span>
          <span className="brand-name">
            Eight Mile <span>PDF</span>
          </span>
        </a>
        <a className="brand-by" href={eightmileUrl('header')} target="_blank" rel="noopener">
          by Eight Mile · websites &amp; web apps
        </a>

        <button className="btn" onClick={onOpen}>
          Open
        </button>
        {panels.filter(p => p.id === 'pages').map(panelButton)}

        <div className="divider" />

        {GROUP_ORDER.map(group =>
          groups.get(group)?.length ? (
            <div className="group" key={group}>
              {groups.get(group)!.map(t => (
                <button key={t.id} className={`btn tool${tool === t.id ? ' active' : ''}`} disabled={!hasDoc} title={t.label} onClick={() => selectTool(t.id)}>
                  <span className="tool-icon">{t.icon}</span>
                  <span className="tool-label">{t.label}</span>
                </button>
              ))}
            </div>
          ) : null,
        )}
      </div>

      <div className="toolbar-row secondary">
        <div className="group">
          <select value={style.family} disabled={!hasDoc} title="Font" onChange={e => applyStyle({ family: e.target.value as FontFamily })}>
            {FAMILIES.map(f => (
              <option key={f} value={f}>
                {familyLabel(f)}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={4}
            max={400}
            title="Font size"
            value={style.size}
            disabled={!hasDoc}
            onChange={e => applyStyle({ size: clamp(Number(e.target.value) || 12, 4, 400) })}
          />
          <button
            className={`btn toggle${style.bold ? ' active' : ''}`}
            disabled={!hasDoc}
            title="Bold"
            // preventDefault keeps focus (and the open inline editor) intact
            onPointerDown={e => e.preventDefault()}
            onMouseDown={e => e.preventDefault()}
            onClick={() => applyStyle({ bold: !style.bold })}
          >
            <b>B</b>
          </button>
          <button
            className={`btn toggle${style.italic ? ' active' : ''}`}
            disabled={!hasDoc}
            title="Italic"
            onPointerDown={e => e.preventDefault()}
            onMouseDown={e => e.preventDefault()}
            onClick={() => applyStyle({ italic: !style.italic })}
          >
            <i>I</i>
          </button>
          <input type="color" title="Colour" value={style.color} disabled={!hasDoc} onChange={e => applyStyle({ color: e.target.value })} />
        </div>

        <div className="divider" />

        <div className="group">
          <button className="btn" onClick={undo} disabled={!canUndo} title="Undo">
            Undo
          </button>
          <button className="btn" onClick={redo} disabled={!canRedo} title="Redo">
            Redo
          </button>
        </div>

        <div className="group">
          <button className="btn" onClick={() => zoomStep(-1)} disabled={!hasDoc} title="Zoom out">
            −
          </button>
          <span className="zoom-label">{Math.round(zoom * 100)}%</span>
          <button className="btn" onClick={() => zoomStep(1)} disabled={!hasDoc} title="Zoom in">
            +
          </button>
          <button
            className={`btn${fitMode === 'width' ? ' active' : ''}`}
            disabled={!hasDoc}
            title="Fit the page to the window"
            onClick={() => editor.set({ fitMode: fitMode === 'width' ? 'none' : 'width' })}
          >
            Fit
          </button>
        </div>

        <div className="divider" />

        <div className="group">{panels.filter(p => p.id !== 'pages').map(panelButton)}</div>

        <button className="btn" onClick={onHelp} title="Keyboard shortcuts and tips">
          Help
        </button>

        <div className="spacer" />

        {label && <span className="doc-label">{label}</span>}
        {barItems.map(({ name, Component }) => (
          <Component key={name} />
        ))}
        <button className="btn primary" onClick={() => runCommand('download')} disabled={!hasDoc}>
          Download PDF
        </button>
      </div>
    </header>
  );
}
