////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { extendDocument, type DocumentParts, type EditorElement } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type {
  Command,
  Contribution,
  DownloadField,
  EditSession,
  ElementKind,
  Exporter,
  ExportStep,
  FootItem,
  Host,
  PageLayer,
  PageWords,
  PanelDef,
  PanelSection,
  Picturer,
  SessionKind,
  ToolDef,
  Typing,
  WelcomeItem,
} from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

export interface Registry {
  readonly contexts: readonly string[];
  readonly kinds: ReadonlyMap<string, ElementKind>;
  readonly sessions: ReadonlyMap<string, SessionKind>;
  readonly tools: readonly ToolDef[];
  readonly panels: readonly PanelDef[];
  readonly sections: readonly PanelSection[];
  readonly commands: readonly Command[];
  readonly pageLayers: readonly PageLayer[];
  readonly hosts: readonly Host[];
  readonly footItems: readonly FootItem[];
  readonly welcomeItems: readonly WelcomeItem[];
  readonly downloadFields: readonly DownloadField[];
  readonly exporters: readonly Exporter[];
  readonly exportSteps: readonly ExportStep[];
  readonly picturer: Picturer | null;
  readonly pageWords: readonly PageWords[];
  readonly typing: readonly (Typing & { name: string })[];
  readonly editsIn: (parts: DocumentParts) => number;
}

const byOrder = (a: { order: number }, b: { order: number }): number => a.order - b.order;

/** Two things of one name are a mistake that would show only as something missing, so the editor does not start with them. */
const named = <T>(what: string, items: T[], nameOf: (item: T) => string): T[] => {
  const seen = new Set<string>();
  for (const name of items.map(nameOf)) {
    if (seen.has(name)) throw new Error(`Two ${what} are called "${name}".`);
    seen.add(name);
  }
  return items;
};

/** Puts together what the contexts bring. */
export const buildRegistry = (contributions: readonly Contribution[]): Registry => {
  const all = <T>(pick: (c: Contribution) => readonly T[] | undefined): T[] => contributions.flatMap(c => pick(c) ?? []);
  const picturers = contributions.flatMap(({ picturer }) => (picturer ? [picturer] : []));
  if (picturers.length > 1) throw new Error('Only one context may turn pages into pictures.');

  return {
    contexts: named(
      'contexts',
      contributions.map(c => c.name),
      name => name,
    ),
    kinds: new Map(
      named(
        'elements',
        all(c => c.elements),
        kind => kind.type,
      ).map(kind => [kind.type, kind]),
    ),
    sessions: new Map(
      named(
        'sessions',
        all(c => c.sessions),
        session => session.kind,
      ).map(session => [session.kind, session]),
    ),
    tools: named(
      'tools',
      all(c => c.tools),
      tool => tool.id,
    ).sort(byOrder),
    panels: named(
      'panels',
      all(c => c.panels),
      panel => panel.id,
    ).sort(byOrder),
    sections: named(
      'panel sections',
      all(c => c.sections),
      section => `${section.panel}/${section.name}`,
    ).sort(byOrder),
    commands: named(
      'commands',
      all(c => c.commands),
      command => command.id,
    ),
    pageLayers: named(
      'page layers',
      all(c => c.pageLayers),
      layer => layer.name,
    ).sort(byOrder),
    hosts: named(
      'hosts',
      all(c => c.hosts),
      host => host.name,
    ),
    footItems: named(
      'foot items',
      all(c => c.footItems),
      item => item.name,
    ).sort(byOrder),
    welcomeItems: named(
      'welcome items',
      all(c => c.welcomeItems),
      item => item.name,
    ).sort(byOrder),
    downloadFields: named(
      'download fields',
      all(c => c.downloadFields),
      field => field.name,
    ).sort(byOrder),
    exporters: named(
      'exporters',
      all(c => c.exporters),
      exporter => exporter.id,
    ).sort(byOrder),
    exportSteps: named(
      'export steps',
      all(c => c.exportSteps),
      step => step.name,
    ).sort(byOrder),
    picturer: picturers[0] ?? null,
    pageWords: named(
      'page words',
      all(c => c.pageWords),
      words => words.name,
    ),
    typing: contributions.flatMap(({ name, typing }) => (typing ? [{ name, ...typing }] : [])),
    editsIn: parts => contributions.reduce((sum, { editsIn }) => sum + (editsIn?.(parts) ?? 0), 0),
  };
};

let current: Registry = buildRegistry([]);

/** Makes these contexts the editor. Called once, before anything is shown; a test calls it with what it needs. */
export const installContexts = (contributions: readonly Contribution[]): void => {
  current = buildRegistry(contributions);
  extendDocument({
    readers: contributions.flatMap(c => c.pageReaders ?? []),
    makeWay: contributions.flatMap(({ makeWay }) => (makeWay ? [makeWay] : [])),
    forget: contributions.flatMap(c => (c.onDocumentClosed ? [c.onDocumentClosed] : [])),
  });
};

export const registry = (): Registry => current;

export const kindOf = (el: EditorElement): ElementKind | undefined => current.kinds.get(el.type);
export const sessionKindOf = (session: EditSession): SessionKind | undefined => current.sessions.get(session.kind);
export const toolById = (id: string): ToolDef | undefined => current.tools.find(tool => tool.id === id);

/** The steps at one place in the export, in their order. */
export const stepsAt = <A extends ExportStep['at']>(at: A): Extract<ExportStep, { at: A }>[] =>
  current.exportSteps.filter((step): step is Extract<ExportStep, { at: A }> => step.at === at);

/** The order they are drawn in: by layer, and as they were added within one. */
export const inDrawOrder = (elements: readonly EditorElement[]): EditorElement[] =>
  // `sort` keeps the order of equals.
  [...elements].sort((a, b) => (kindOf(a)?.layer ?? 0) - (kindOf(b)?.layer ?? 0));
