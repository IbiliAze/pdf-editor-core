////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Checkbox, NativeSelect, Tabs, TextInput } from '@mantine/core';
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
  const [kind, setKind] = useState<LinkTarget['kind']>(element.target.kind);
  const [url, setUrl] = useState(element.target.kind === 'url' ? element.target.url : '');
  // The page it led to may have been deleted since.
  const ledTo = element.target.kind === 'page' ? element.target.pageId : null;
  const [pageId, setPageId] = useState((pages.find(({ id }) => id === ledTo) ?? pages[0])?.id ?? '');
  const [border, setBorder] = useState(element.border ?? false);

  const save = () => {
    const target: LinkTarget = kind === 'url' ? { kind: 'url', url } : { kind: 'page', pageId };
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
          <Button variant="default" onClick={remove}>
            Remove
          </Button>
          <Button onClick={save} disabled={kind === 'url' && !url.trim()}>
            Save
          </Button>
        </>
      }
    >
      <Tabs value={kind} onChange={value => setKind(value as LinkTarget['kind'])}>
        <Tabs.List mb={14} aria-label="Where it leads">
          <Tabs.Tab value="url">Web address</Tabs.Tab>
          <Tabs.Tab value="page">Page in this file</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="url">
          <TextInput
            label="Address"
            data-autofocus
            placeholder="example.com/handbook"
            description="https:// is added when you leave it off."
            value={url}
            onChange={event => setUrl(event.currentTarget.value)}
          />
        </Tabs.Panel>
        <Tabs.Panel value="page">
          <NativeSelect
            label="Go to"
            data={pages.map(({ id }, i) => ({ value: id, label: `Page ${i + 1}` }))}
            value={pageId}
            onChange={event => setPageId(event.currentTarget.value)}
          />
        </Tabs.Panel>
      </Tabs>
      <Checkbox label="Show a border around the link" checked={border} onChange={event => setBorder(event.currentTarget.checked)} />
    </Modal>
  );
}
