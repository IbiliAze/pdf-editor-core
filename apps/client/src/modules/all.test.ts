////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { CONTEXTS } from './all';
import { buildRegistry } from './workspace/application/registry';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Everything the editor is made of, in the order it is shown or done. A context that stops bringing something, or brings
 * it to another place, changes this list, which is the one place where that can be seen at a glance.
 */
describe('what the contexts bring', () => {
  const { contexts, kinds, sessions, tools, panels, sections, pageLayers, hosts, footItems, welcomeItems, downloadFields, exporters, exportSteps, picturer } =
    buildRegistry(CONTEXTS);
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
      footItems: names(footItems),
      welcomeItems: names(welcomeItems),
      downloadFields: names(downloadFields),
      exporters: ids(exporters),
    }).toEqual({
      contexts: ['workspace', 'pages', 'outline', 'text', 'markup', 'review', 'forms', 'redaction', 'decorations', 'details', 'recognition', 'search', 'export', 'convert', 'compare', 'account', 'library'],
      elements: ['edit', 'blockedit', 'text', 'whiteout', 'highlight', 'linemark', 'path', 'shape', 'image', 'note', 'link', 'stamp', 'measure', 'field', 'redact'],
      sessions: ['line', 'block', 'element'],
      tools: [
        'select',
        'edittext',
        'editpara',
        'text',
        'image',
        'signature',
        'stamp',
        'field',
        'redact',
        'whiteout',
        'highlight',
        'underline',
        'strikeout',
        'pen',
        'note',
        'link',
        'rect',
        'ellipse',
        'line',
        'arrow',
        'crop',
        'measure',
      ],
      panels: ['pages', 'style', 'search', 'comments', 'document'],
      sections: ['pages/bookmarks', 'style/field', 'document/form-fields', 'document/decorations', 'document/recognised', 'document/details', 'document/compare'],
      pageLayers: ['forms', 'matches', 'comments', 'decorations', 'text', 'crop'],
      hosts: ['split', 'crop-bar', 'crop-dialog', 'signature', 'link', 'stamp', 'measure', 'field-kinds', 'recognise-dialog', 'recognising', 'export-dialog', 'download-progress', 'download-done', 'comparison', 'account-gate', 'account-dialog', 'library'],
      footItems: ['recent-documents', 'account'],
      welcomeItems: ['recent-documents'],
      downloadFields: ['resolution', 'bookmarks', 'comments', 'flatten', 'sheets', 'smaller', 'password'],
      exporters: ['pdf', 'png', 'jpeg', 'text', 'markdown', 'csv'],
    });
    expect(picturer).not.toBeNull();
  });

  it('writes the answers of a form before anything is drawn over them, and locks the file last', () => {
    expect(exportSteps.map(({ at, name }) => `${at}: ${name}`)).toEqual([
      'prepare: left-out-comments',
      'beforeDrawing: answers-for-sheets',
      'onPage: recognised',
      'beforeDrawing: form',
      'onPage: decorations',
      'finalize: new-fields',
      'finalize: comments',
      'finalize: crop',
      'postSave: sheets',
      'finalize: marks-on-sheets',
      'finalize: cropped',
      'finalize: outline',
      'postSave: smaller',
      'finalize: details',
      'finalize: producer',
      'postSave: password',
    ]);
  });

  it('draws what covers before what lies on top', () => {
    const layer = (type: string) => kinds.get(type)?.layer ?? 0;
    const order = ['redact', 'whiteout', 'edit', 'highlight', 'text', 'image', 'shape', 'path', 'stamp', 'measure', 'note'];
    expect(order.map(layer)).toEqual(order.map(layer).sort((a, b) => a - b));
  });
});
