////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Icon } from '@eightmile/icons';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { buildRegistry, inDrawOrder, installContexts, kindOf, registry, sessionKindOf, stepsAt, toolById } from './registry';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Contribution, ExportStep } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

const NOTHING = () => null;
const tool = (id: string, order: number) => ({ id, label: id, icon: NOTHING as unknown as Icon, hint: '', group: 'insert' as const, order });
const step = (name: string, at: ExportStep['at'], order: number) => ({ name, at, order, run: async () => undefined }) as unknown as ExportStep;

describe('the registry', () => {
  it('puts what the contexts bring in order, whichever came first', () => {
    const { tools, panels, contexts } = buildRegistry([
      { name: 'late', tools: [tool('c', 30)], panels: [{ id: 'z', label: '', icon: NOTHING as unknown as Icon, order: 2, Component: NOTHING }] },
      {
        name: 'early',
        tools: [tool('a', 10), tool('b', 20)],
        panels: [{ id: 'y', label: '', icon: NOTHING as unknown as Icon, order: 1, Component: NOTHING }],
      },
    ]);
    expect(contexts).toEqual(['late', 'early']);
    expect(tools.map(({ id }) => id)).toEqual(['a', 'b', 'c']);
    expect(panels.map(({ id }) => id)).toEqual(['y', 'z']);
  });

  it.each<[string, Contribution, Contribution]>([
    ['contexts', { name: 'a' }, { name: 'a' }],
    ['tools', { name: 'a', tools: [tool('pen', 1)] }, { name: 'b', tools: [tool('pen', 2)] }],
    [
      'elements',
      { name: 'a', elements: [{ type: 'text', render: NOTHING, draw: async () => undefined }] },
      { name: 'b', elements: [{ type: 'text', render: NOTHING, draw: async () => undefined }] },
    ],
    ['export steps', { name: 'a', exportSteps: [step('form', 'onPage', 1)] }, { name: 'b', exportSteps: [step('form', 'finalize', 1)] }],
    [
      'panel sections',
      { name: 'a', sections: [{ panel: 'p', name: 's', order: 1, Component: NOTHING }] },
      { name: 'b', sections: [{ panel: 'p', name: 's', order: 2, Component: NOTHING }] },
    ],
  ])('refuses two %s of one name, which would show only as something missing', (what, a, b) => {
    expect(() => buildRegistry([a, b])).toThrow(`Two ${what} are called`);
  });

  it('refuses a second way of turning pages into pictures', () => {
    const picturer = { pages: () => [], picture: async () => null };
    expect(() =>
      buildRegistry([
        { name: 'a', picturer },
        { name: 'b', picturer },
      ]),
    ).toThrow('Only one context');
    expect(buildRegistry([{ name: 'a', picturer }]).picturer).toBe(picturer);
  });
});

describe('the contexts that are installed', () => {
  beforeEach(() =>
    installContexts([
      {
        name: 'test',
        tools: [tool('pen', 1)],
        elements: [
          { type: 'over', layer: 5, render: NOTHING, draw: async () => undefined },
          { type: 'plain', render: NOTHING, draw: async () => undefined },
        ],
        sessions: [{ kind: 'typing', commit: () => undefined }],
        exportSteps: [step('second', 'onPage', 2), step('first', 'onPage', 1), step('last', 'postSave', 1)],
      },
    ]),
  );

  it('are asked by name', () => {
    expect(registry().contexts).toEqual(['test']);
    expect(toolById('pen')?.id).toBe('pen');
    expect(toolById('crayon')).toBeUndefined();
    expect(kindOf(element({ type: 'over' }))?.layer).toBe(5);
    expect(sessionKindOf({ kind: 'typing' } as never)?.kind).toBe('typing');
  });

  it('run their steps in order, each at its place', () => {
    expect(stepsAt('onPage').map(({ name }) => name)).toEqual(['first', 'second']);
    expect(stepsAt('postSave').map(({ name }) => name)).toEqual(['last']);
    expect(stepsAt('finalize')).toEqual([]);
  });

  it('draw by layer, and as things were added within one', () => {
    const drawn = [
      element({ id: 1, type: 'over' }),
      element({ id: 2, type: 'plain' }),
      element({ id: 3, type: 'unheard of' }),
      element({ id: 4, type: 'over' }),
    ];
    expect(inDrawOrder(drawn).map(({ id }) => id)).toEqual([2, 3, 1, 4]);
  });
});
