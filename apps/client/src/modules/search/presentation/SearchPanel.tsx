////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useCallback, useEffect, useMemo, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument } from '../../document';
import { highlightRect } from '../../markup';
import { redactRect } from '../../redaction';
import { addElements, editor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { findInLines } from '../application/find';
import { showMatches, useSearch } from '../application/searchStore';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Match } from '../domain/match';
////////////////////////////////////////////////////////////////////////////////////////??

/** Finds words on every page, and marks or removes all of them at once. */
export default function SearchPanel() {
  const pages = useDocument(s => s.pages);
  const pageText = useDocument(s => s.pageText);

  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const index = useSearch(s => s.index);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);

  // Searching has to see every page, not just the ones that were scrolled to.
  useEffect(() => {
    if (!pages.length) return;
    const missing = pages.filter(p => !pageText[p.id]).length;
    if (!missing) return;
    setScanning(true);
    void openDocument
      .get()
      .ensureAllPageText((done, total) => setProgress(done / total))
      .finally(() => setScanning(false));
    // Only when it opens or the pages change: what is read on the way must not start it again.
  }, [pages]);

  const matches: Match[] = useMemo(() => {
    if (!query.trim()) return [];
    const out: Match[] = [];
    for (const page of pages) {
      const lines = pageText[page.id]?.lines;
      if (!lines) continue;
      out.push(...findInLines(lines, query, { caseSensitive, wholeWord }));
    }
    return out;
  }, [query, pages, pageText, caseSensitive, wholeWord]);

  // The layer over the pages shows them, and forgets them when the panel goes.
  useEffect(() => showMatches(matches, JSON.stringify([query, caseSensitive, wholeWord])), [matches]);
  useEffect(() => () => showMatches([], ''), []);

  const go = useCallback(
    (delta: number) => {
      if (!matches.length) return;
      const next = (index + delta + matches.length) % matches.length;
      useSearch.setState({ index: next });
      editor.set({ activePageId: matches[next].pageId });
    },
    [index, matches],
  );

  const close = () => editor.set({ panel: null });

  return (
    <aside className="panel">
      <header className="sidebar-head">
        <strong>Find</strong>
        <button className="modal-close" onClick={close} aria-label="Close find">
          ×
        </button>
      </header>
      <div className="panel-body">
        <input
          className="panel-input"
          autoFocus
          placeholder="Find in document"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') go(e.shiftKey ? -1 : 1);
            if (e.key === 'Escape') close();
          }}
        />
        <div className="panel-row">
          <label className="checkline">
            <input type="checkbox" checked={caseSensitive} onChange={e => setCaseSensitive(e.target.checked)} />
            Match case
          </label>
          <label className="checkline">
            <input type="checkbox" checked={wholeWord} onChange={e => setWholeWord(e.target.checked)} />
            Whole word
          </label>
        </div>
        <div className="panel-row">
          <span className="hint">
            {scanning
              ? `Reading pages… ${Math.round(progress * 100)}%`
              : query.trim()
                ? matches.length
                  ? `${index + 1} of ${matches.length}`
                  : 'No matches'
                : `${pages.length} page${pages.length === 1 ? '' : 's'}`}
          </span>
          <span className="spacer" />
          <button className="btn" disabled={!matches.length} onClick={() => go(-1)}>
            ↑
          </button>
          <button className="btn" disabled={!matches.length} onClick={() => go(1)}>
            ↓
          </button>
        </div>
        <div className="panel-row">
          <button
            className="btn"
            disabled={!matches.length}
            title="Add a highlight over every match"
            onClick={() => addElements(matches.map(m => highlightRect(m.pageId, m.rect)))}
          >
            Highlight all
          </button>
          <button
            className="btn"
            // Pages that are still to be read may have more of them, and none may be left behind.
            disabled={!matches.length || scanning}
            title="Mark every match for removal"
            onClick={() => addElements(matches.map(m => redactRect(m.pageId, m.rect)))}
          >
            Redact all
          </button>
        </div>
      </div>
    </aside>
  );
}
