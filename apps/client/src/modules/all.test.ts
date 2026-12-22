////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { CONTEXTS } from './all';
import { buildRegistry } from './workspace/application/registry';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Everything the editor is made of, in the order it is shown or done. A context that stops bringing something, or brings
 * it to another place, changes this list, which is the one place where that can be seen at a glance.
 */
describe('what the contexts bring', () => {
  const { contexts, kinds, sessions, tools, panels, sections, pageLayers, hosts, barItems, exporters, exportSteps, picturer } = buildRegistry(CONTEXTS);
  const ids = (items: readonly { id: string }[]) => items.map(({ id }) => id);
  const names = (items: readonly { name: string }[]) => items.map(({ name }) => name);

  it('is what the editor has', () => {
    expect({
      contexts,
      elements: [...kinds.keys()],
      sessions: [...sessions.keys()],
      tools: ids(tools),
      panels: ids(panels),
      sections: sections.map(({ panel, name }) => `${panel}/${name}`),
      pageLayers: names(pageLayers),
      hosts: names(hosts),
      barItems: names(barItems),
      exporters: ids(exporters),
    }).toEqual({
      contexts: ['workspace', 'pages', 'text', 'markup', 'forms', 'redaction', 'decorations', 'search', 'export', 'account'],
      elements: ['edit', 'blockedit', 'text', 'whiteout', 'highlight', 'path', 'shape', 'image', 'note', 'link', 'redact'],
      sessions: ['line', 'block', 'element'],
      tools: [
        'select',
        'edittext',
        'editpara',
        'text',
        'image',
        'signature',
        'whiteout',
        'highlight',
        'pen',
        'note',
        'link',
        'rect',
        'ellipse',
        'line',
        'arrow',
        'redact',
      ],
      panels: ['pages', 'search', 'document'],
      sections: ['document/form-fields', 'document/decorations'],
      pageLayers: ['forms', 'matches', 'decorations', 'text'],
      hosts: ['signature', 'link', 'export-dialog', 'download-done', 'account-gate', 'account-dialog'],
      barItems: ['account'],
      exporters: ['pdf'],
    });
    expect(picturer).not.toBeNull();
  });

  it('writes the answers of a form before anything is drawn over them, and locks the file last', () => {
    expect(exportSteps.map(({ at, name }) => `${at}: ${name}`)).toEqual([
      'beforeDrawing: form',
      'onPage: decorations',
      'finalize: producer',
      'postSave: password',
    ]);
  });

  it('draws what covers before what lies on top', () => {
    const layer = (type: string) => kinds.get(type)?.layer ?? 0;
    const order = ['redact', 'whiteout', 'edit', 'highlight', 'text', 'image', 'shape', 'path', 'note'];
    expect(order.map(layer)).toEqual(order.map(layer).sort((a, b) => a - b));
  });
});
