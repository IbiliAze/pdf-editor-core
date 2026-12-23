////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Alert, Button, NativeSelect, Text, TextInput } from '@mantine/core';
import { useMemo, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { parsePageRange, useDocument } from '../../document';
import { registry, type ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { download, useDownloads, type DownloadStart } from '../application/download';
import { exportStateOf } from '../application/exportState';
import { chooseStrategy, picturedPages } from '../application/strategy';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
////////////////////////////////////////////////////////////////////////////////////////??

const QUALITIES = [
  { value: 150, label: '150 dpi (smaller file)' },
  { value: 200, label: '200 dpi' },
  { value: 300, label: '300 dpi (sharper)' },
];

const AT_FIRST: ExportOptions = { flattenForms: false, redactDpi: 200 };

const counted = (n: number): string => `${n} page${n === 1 ? '' : 's'}`;

/** Shown while the dialog is open, so that each time it opens it starts from the document as it is. */
export default function ExportDialogHost() {
  const open = useDownloads(s => s.dialogOpen);
  const hasDocument = useDocument(s => s.pages.length > 0);
  const startWith = useDownloads(s => s.startWith);
  return open && hasDocument ? <ExportDialog startWith={startWith} onClose={() => useDownloads.setState({ dialogOpen: false, startWith: {} })} /> : null;
}

/** Everything that happens between pressing Download and the file arriving. */
function ExportDialog({ startWith, onClose }: { startWith: DownloadStart; onClose: () => void }) {
  const pages = useDocument(s => s.pages);
  const defaultName = useDocument(s => s.fileName || 'document');

  const [fileName, setFileName] = useState(`${defaultName}-edited`);
  const [range, setRange] = useState('all');

  const { exporters, downloadFields } = registry();
  const [kind, setKind] = useState(startWith.exporter ?? exporters[0].id);
  const exporter = exporters.find(({ id }) => id === kind) ?? exporters[0];
  // Each kind has answers of its own: a password that was typed for a PDF has no place in a picture.
  const [answers, setAnswers] = useState<Readonly<Record<string, ExportOptions>>>({ [kind]: { ...AT_FIRST, ...startWith.options } });
  const options = answers[exporter.id] ?? AT_FIRST;
  const change = (patch: Partial<ExportOptions>) => setAnswers(all => ({ ...all, [exporter.id]: { ...AT_FIRST, ...all[exporter.id], ...patch } }));
  const fields = downloadFields.filter(field => field.exporters.includes(exporter.id));

  const pageIds = useMemo(() => parsePageRange(range, pages.length).flatMap(i => (pages[i] ? [pages[i].id] : [])), [range, pages]);
  const pictured = useMemo(() => (pageIds.length ? picturedPages(exportStateOf(), pageIds).length : 0), [pageIds]);
  const isNewFile = useMemo(() => pageIds.length > 0 && chooseStrategy(exportStateOf(), pageIds) === 'rebuild', [pageIds]);

  const start = () => {
    onClose();
    void download([
      {
        fileName: fileName.trim() || defaultName,
        exporter: exporter.id,
        ...options,
        pageIds: pageIds.length === pages.length ? undefined : pageIds,
      },
    ]);
  };

  return (
    <Modal
      title="Download"
      width={480}
      onClose={onClose}
      footer={
        <>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!pageIds.length || fields.some(({ ready }) => ready && !ready(options))} onClick={start}>
            Download
          </Button>
        </>
      }
    >
      <TextInput label="File name" data-autofocus value={fileName} onChange={event => setFileName(event.currentTarget.value)} />
      {exporters.length > 1 && (
        <NativeSelect
          label="Kind of file"
          description={exporter.hint}
          data={exporters.map(({ id, label }) => ({ value: id, label }))}
          value={exporter.id}
          onChange={event => setKind(event.currentTarget.value)}
        />
      )}
      <TextInput
        label="Pages"
        description={`${pageIds.length} of ${counted(pages.length)}. Write all, or for example 1-3, 7.`}
        error={!pageIds.length && 'That range does not match any pages. Check the numbers.'}
        value={range}
        onChange={event => setRange(event.currentTarget.value)}
      />
      {fields.map(({ name, Component }) => (
        <Component key={name} options={options} change={change} pageIds={pageIds} />
      ))}
      {exporter.id === 'pdf' && isNewFile && (
        <Text size="sm" c="dimmed">
          This download is written as a new file: attachments and the original's properties are left behind, and form fields may not stay fillable.
        </Text>
      )}
      {exporter.id !== 'pdf' && pictured > 0 && (
        <Text size="sm" c="dimmed">
          What is under your redaction boxes is not in this file. The same words anywhere you did not mark stay in it, so check the download.
        </Text>
      )}
      {exporter.id === 'pdf' && pictured > 0 && (
        <Alert color="warning" title={`${counted(pictured)} will be flattened to an image`}>
          <Text size="sm" mb={12}>
            That is what removes what is under the boxes. Text on those pages stops being selectable or searchable. The same words anywhere you did not mark
            stay in the file, so check the download.
          </Text>
          <NativeSelect
            label="Quality"
            data={QUALITIES.map(({ value, label }) => ({ value: String(value), label }))}
            value={options.redactDpi}
            onChange={event => change({ redactDpi: Number(event.currentTarget.value) })}
          />
        </Alert>
      )}
    </Modal>
  );
}
