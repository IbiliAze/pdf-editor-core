////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMemo, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { parsePageRange, useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { download, useDownloads } from '../application/download';
import { exportStateOf } from '../application/exportState';
import { chooseStrategy, picturedPages } from '../application/strategy';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
////////////////////////////////////////////////////////////////////////////////////////??

/** Shown while the dialog is open, so that each time it opens it starts from the document as it is. */
export default function ExportDialogHost() {
  const open = useDownloads(s => s.dialogOpen);
  const hasDocument = useDocument(s => s.pages.length > 0);
  return open && hasDocument ? <ExportDialog onClose={() => useDownloads.setState({ dialogOpen: false })} /> : null;
}

/** Everything that happens between pressing Download and the file arriving. */
function ExportDialog({ onClose }: { onClose: () => void }) {
  const pages = useDocument(s => s.pages);
  const defaultName = useDocument(s => s.fileName || 'document');
  const formFields = useDocument(s => s.formFields);

  const [fileName, setFileName] = useState(`${defaultName}-edited`);
  const [range, setRange] = useState('all');
  const [flattenForms, setFlattenForms] = useState(false);
  const [protect, setProtect] = useState(false);
  const [password, setPassword] = useState('');
  const [dpi, setDpi] = useState(200);

  const pageIds = useMemo(
    () =>
      parsePageRange(range, pages.length)
        .map(i => pages[i]?.id)
        .filter(Boolean) as string[],
    [range, pages],
  );

  const rasterCount = useMemo(() => {
    if (!pageIds.length) return 0;
    return picturedPages(exportStateOf(), pageIds).length;
  }, [pageIds]);

  const hasForms = Object.values(formFields).some(f => f.length);

  const newFile = useMemo(() => !!pageIds.length && chooseStrategy(exportStateOf(), pageIds) === 'rebuild', [pageIds]);

  return (
    <Modal
      title="Download PDF"
      width={460}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!pageIds.length || (protect && password.length < 4)}
            onClick={() => {
              onClose();
              void download([
                {
                  fileName: fileName.trim() || defaultName,
                  pageIds: pageIds.length === pages.length ? undefined : pageIds,
                  flattenForms,
                  redactDpi: dpi,
                  password: protect ? { userPassword: password } : undefined,
                },
              ]);
            }}
          >
            Download
          </button>
        </>
      }
    >
      <div className="auth-form">
        <label>
          File name
          <input value={fileName} onChange={e => setFileName(e.target.value)} />
        </label>
        <label>
          Pages
          <input value={range} onChange={e => setRange(e.target.value)} />
          <span className="hint">
            {pageIds.length ? `${pageIds.length} of ${pages.length} page${pages.length === 1 ? '' : 's'}.` : 'That range does not match any pages.'}
          </span>
        </label>

        {hasForms && (
          <label className="checkline">
            <input type="checkbox" checked={flattenForms} onChange={e => setFlattenForms(e.target.checked)} />
            Flatten form fields so they cannot be changed
          </label>
        )}

        {newFile && (
          <p className="hint">
            This download is written as a new file: bookmarks, attachments and document properties are left behind, and form fields may not stay fillable.
          </p>
        )}

        <label className="checkline">
          <input type="checkbox" checked={protect} onChange={e => setProtect(e.target.checked)} />
          Protect with a password
        </label>
        {protect && (
          <>
            <label>
              Password
              <input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
              <span className="hint">Anyone opening the file will need this. Keep a copy: it cannot be recovered.</span>
            </label>
          </>
        )}

        {rasterCount > 0 && (
          <div className="callout">
            <strong>
              {rasterCount} page{rasterCount === 1 ? '' : 's'} will be flattened to an image.
            </strong>
            <p>
              That is what removes what is under the boxes. Text on those pages stops being selectable or searchable. The same words anywhere you did not mark
              stay in the file, so check the download.
            </p>
            <label className="rangeline">
              Quality
              <select value={dpi} onChange={e => setDpi(Number(e.target.value))}>
                <option value={150}>150 dpi (smaller file)</option>
                <option value={200}>200 dpi</option>
                <option value={300}>300 dpi (sharper)</option>
              </select>
            </label>
          </div>
        )}
      </div>
    </Modal>
  );
}
