/** The module as another tab has it: loaded by itself, with nothing given yet. */
const anotherTab = async (): Promise<typeof import('./ids')> => {
  vi.resetModules();
  return import('./ids');
};

describe('the number of an element', () => {
  it('goes on above every number of a document that is opened again', async () => {
    const { lastNid, nid, nidsAbove } = await anotherTab();
    expect([nid(), nid(), lastNid()]).toEqual([1, 2, 2]);
    nidsAbove(40);
    expect(nid()).toBe(41);
    nidsAbove(7);
    expect(nid()).toBe(42);
  });
});

describe('the name of a page, a file or a picture', () => {
  it('is never given twice, not even by another tab', async () => {
    const here = await anotherTab();
    const there = await anotherTab();
    const names = [here.sid('p'), here.sid('p'), there.sid('p'), there.sid('p'), here.sid('src')];
    expect(new Set(names).size).toBe(names.length);
    expect(names.every(name => /^(p|src)-[0-9a-f]+-\d+$/.test(name))).toBe(true);
  });

  it('is long and random for a document, because all of a browser’s documents lie side by side', async () => {
    const { documentName } = await anotherTab();
    expect(documentName()).toMatch(/^[0-9a-f]{32}$/);
    expect(documentName()).not.toBe(documentName());
  });
});
