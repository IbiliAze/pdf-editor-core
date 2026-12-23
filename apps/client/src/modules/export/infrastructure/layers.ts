/**
 * The layers of a document: groups of what is drawn, each of which a reader shows or hides (ISO 32000-1, 8.11). Which of
 * them are off stands in the file's catalogue, and copying pages into a new file leaves that behind. Readers then show
 * all of it: remarks that nobody saw on the screen would be on the pages, and in the picture of one that is redacted.
 */

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { drawObject, PDFArray, PDFDict, PDFHexString, PDFName, PDFNumber, PDFRef, PDFStream, PDFString, type PDFDocument, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { applyMatrix, type Matrix } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

const name = PDFName.of;
const LAYER = name('OC');

/** What is said of a group in the new file: its name, and what it is for. Whom it was made by and with is not part of that. */
const GROUP_KEYS = ['Type', 'Name', 'Usage'].map(name);
const CHOICE_KEYS = ['Type', 'OCGs', 'P', 'VE'].map(name);
/** When a reader may switch a layer by itself, with the word for its state then. */
const EVENTS = { View: 'ViewState', Print: 'PrintState', Export: 'ExportState' };
const STATES = new Set<PDFObject | undefined>([name('ON'), name('OFF')]);

/** Deeper than this nobody orders layers, and a list that holds itself has no end. */
const DEEPEST = 10;

const dictIn = (dict: PDFDict | undefined, key: string): PDFDict | undefined => {
  const value = dict?.lookup(name(key));
  return value instanceof PDFDict ? value : undefined;
};
const listIn = (dict: PDFDict | undefined, key: string): PDFObject[] => {
  const value = dict?.lookup(name(key));
  return value instanceof PDFArray ? value.asArray() : [];
};

const propertiesOf = ({ catalog }: PDFDocument): PDFDict | undefined => dictIn(catalog, 'OCProperties');

/** The groups that a file lists. A reader shows whatever is on another. */
export const groupsOf = (doc: PDFDocument): PDFRef[] => listIn(propertiesOf(doc), 'OCGs').filter(group => group instanceof PDFRef);

/** Which of the groups that a file lists are on when it is opened, as the editor shows it. */
const statesOf = (doc: PDFDocument): Map<PDFObject, boolean> => {
  const config = dictIn(propertiesOf(doc), 'D');
  const [on, off] = [new Set(listIn(config, 'ON')), new Set(listIn(config, 'OFF'))];
  const isOnAtFirst = config?.lookup(name('BaseState')) !== name('OFF');
  const states = new Map<PDFObject, boolean>();
  // Without a word on how it is shown at first a reader shows all of it.
  for (const ref of config ? groupsOf(doc) : []) {
    const group = doc.context.lookup(ref);
    if (!(group instanceof PDFDict)) continue;
    // A group that is off while it is looked at is off, whatever the list says.
    const isOffToView = dictIn(dictIn(group, 'Usage'), 'View')?.lookup(name('ViewState')) === name('OFF');
    states.set(ref, !off.has(ref) && (on.has(ref) || isOnAtFirst) && !isOffToView);
  }
  return states;
};

/** How several groups decide together: the state that settles it, and whether what is on them is shown then. Otherwise it is the other way. */
type Rule = readonly [settles: boolean, isShown: boolean];
const RULES = new Map<PDFObject | undefined, Rule>([
  [undefined, [true, true]],
  [name('AnyOn'), [true, true]],
  [name('AllOn'), [false, false]],
  [name('AnyOff'), [false, true]],
  [name('AllOff'), [true, false]],
]);
const OPERATORS = new Map<PDFObject | undefined, Rule>([
  [name('And'), [false, false]],
  [name('Or'), [true, true]],
  [name('Not'), [false, true]],
]);

/** One that is not listed, and so has no state, settles it as well: a reader shows what it cannot tell of. */
const settled = (states: readonly (boolean | undefined)[], [settles, isShown]: Rule): boolean => {
  const at = states.findIndex(state => state === undefined || state === settles);
  return at < 0 ? !isShown : states[at] === undefined || isShown;
};

/**
 * Whether what is on this layer is hidden when the file is opened. It is one group, or a choice between several, and is
 * told as pdf.js does, because the page on the screen is what somebody goes by.
 */
export const isOff = (doc: PDFDocument, layer: PDFObject | undefined): boolean => {
  const { context } = doc;
  const states = statesOf(doc);
  const byExpression = (list: PDFArray, depth = 0): boolean | null => {
    const [operator, ...rest] = list.asArray();
    const rule = OPERATORS.get(context.lookup(operator));
    if (!rule || !rest.length || depth >= DEEPEST) return null;
    const each = rest.map(one => {
      const inner = context.lookup(one);
      return inner instanceof PDFArray ? (byExpression(inner, depth + 1) ?? true) : states.get(one);
    });
    return settled(context.lookup(operator) === name('Not') ? each.slice(0, 1) : each, rule);
  };

  const found = context.lookup(layer);
  if (!(found instanceof PDFDict) || !states.size) return false;
  const type = found.lookup(name('Type'));
  if (type === name('OCG')) return states.get(layer!) === false;
  if (type !== name('OCMD')) return false;
  const expression = found.lookup(name('VE'));
  const said = expression instanceof PDFArray ? byExpression(expression) : null;
  if (said !== null) return !said;
  const groups = found.lookup(name('OCGs'));
  const rule = RULES.get(found.lookup(name('P')));
  if (!rule || !(groups instanceof PDFArray || groups instanceof PDFDict)) return false;
  const each = groups instanceof PDFArray ? groups.asArray() : [found.get(name('OCGs'))!];
  return !settled(
    each.map(group => states.get(group)),
    rule,
  );
};

/**
 * What a field is drawn with, on the layer that the field is on: for when it becomes part of its page. It is a drawing
 * around the other one, because more may be drawn with that, and it may be on a layer of its own.
 */
export const onLayerOf = (field: PDFDict, look: PDFRef): PDFRef => {
  const { context } = field;
  const drawing = context.lookup(look);
  if (!(field.lookup(LAYER) instanceof PDFDict) || !(drawing instanceof PDFStream)) return look;
  const numbers = (key: string): number[] => listIn(drawing.dict, key).map(value => (value instanceof PDFNumber ? value.asNumber() : 0));
  const [left, foot, right, top] = numbers('BBox');
  const turned = numbers('Matrix');
  const corners = [left, right].flatMap(x => [foot, top].map(y => applyMatrix((turned.length ? turned : [1, 0, 0, 1, 0, 0]) as Matrix, x, y)));
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return context.register(context.formXObject([drawObject('Look')], { BBox: box, OC: field.get(LAYER)!, Resources: { XObject: { Look: look } } }));
};

/** Every dictionary of a file, however deep it stands. A list may be longer than what a browser takes as the arguments of one call. */
function* dictionariesIn({ context }: PDFDocument): Generator<PDFDict> {
  const waiting: PDFObject[] = context.enumerateIndirectObjects().map(([, object]) => object);
  for (let object = waiting.pop(); object; object = waiting.pop()) {
    if (object instanceof PDFArray) for (const one of object.asArray()) waiting.push(one);
    else if (object instanceof PDFStream) waiting.push(object.dict);
    else if (object instanceof PDFDict) {
      yield object;
      for (const one of object.values()) waiting.push(one);
    }
  }
}

interface Group {
  number: number;
  isOn: boolean;
}

/** One document whose pages are copied, with the numbers its groups were given. */
interface Source {
  config: PDFDict | undefined;
  groups: ReadonlyMap<PDFObject, Group>;
}

/**
 * Takes the layers of documents over into a new one. Each group is given a number while its own document is still whole,
 * and what of them arrived with the pages is found by it, however often a page was copied and by whom.
 *
 * With `isNameless` nothing of what the documents say of their layers comes along: a file with a redacted page gets none
 * of the original's own words about itself (ADR-0012).
 */
export class Layers {
  private readonly sources: Source[] = [];
  private count = 0;
  /** What a group's number is called, until the file is written. No document can have it already. */
  private readonly key = name(`Layer${Math.random()}`);

  constructor(private readonly isNameless: boolean) {}

  /** Before anything is copied out of `doc`. What is not to come along has to be gone by then. */
  take(doc: PDFDocument): void {
    const properties = propertiesOf(doc);
    // One without a list of them may have layers all the same, and those have names.
    if (!properties && !this.isNameless) return;
    const groups = new Map<PDFObject, Group>();
    for (const [ref, isOn] of statesOf(doc)) {
      this.count += 1;
      groups.set(ref, { number: this.count, isOn });
      doc.context.lookup(ref, PDFDict).set(this.key, PDFNumber.of(this.count));
    }
    for (const dict of dictionariesIn(doc)) {
      const type = dict.lookup(name('Type'));
      if (type === name('OCG')) this.strip(dict);
      else if (type === name('OCMD')) for (const key of dict.keys()) if (!CHOICE_KEYS.includes(key)) dict.delete(key);
    }
    this.sources.push({ config: dictIn(properties, 'D'), groups });
  }

  private strip(group: PDFDict): void {
    for (const key of group.keys()) if (key !== this.key && !GROUP_KEYS.includes(key)) group.delete(key);
    if (!this.isNameless) return;
    const usage = dictIn(group, 'Usage');
    const states = Object.entries(EVENTS).flatMap(([event, key]) => {
      const state = dictIn(usage, event)?.lookup(name(key));
      return STATES.has(state) ? [[event, { [key]: state! }] as const] : [];
    });
    group.set(name('Name'), PDFString.of('Layer'));
    if (states.length) group.set(name('Usage'), group.context.obj(Object.fromEntries(states)));
    else group.delete(name('Usage'));
  }

  /** After everything was copied. A layer that nothing in the file is on is not among those that arrived. */
  put(out: PDFDocument): void {
    const { context } = out;
    const arrived = new Map<number, PDFRef>();
    for (const [ref, object] of this.count ? context.enumerateIndirectObjects() : []) {
      const number = object instanceof PDFDict ? object.get(this.key) : undefined;
      if (!(object instanceof PDFDict) || !(number instanceof PDFNumber)) continue;
      object.delete(this.key);
      arrived.set(number.asNumber(), ref);
    }
    if (!arrived.size) return;

    const found = this.sources.map(source => new Arrived(out, source, arrived, this.isNameless));
    const all = found.flatMap(({ refs }) => refs);
    if (this.isNameless) for (const [i, ref] of all.entries()) context.lookup(ref, PDFDict).set(name('Name'), PDFString.of(`Layer ${i + 1}`));
    const lists = {
      ON: found.flatMap(({ on }) => on),
      OFF: found.flatMap(({ off }) => off),
      Order: found.flatMap(({ order }) => order),
      RBGroups: found.flatMap(({ oneAtATime }) => oneAtATime),
      Locked: found.flatMap(({ locked }) => locked),
      AS: found.flatMap(({ events }) => events),
    };
    const config = Object.fromEntries(Object.entries(lists).filter(([key, list]) => list.length || key === 'Order'));
    out.catalog.set(name('OCProperties'), context.obj({ OCGs: all, D: config }));
  }
}

/** What there is to say in a new file of the layers that came out of one document. */
class Arrived {
  readonly refs: PDFRef[] = [];
  readonly on: PDFRef[] = [];
  readonly off: PDFRef[] = [];
  readonly order: PDFObject[];
  /** Of these only one is on at a time. */
  readonly oneAtATime: PDFObject[];
  readonly locked: PDFRef[];
  readonly events: PDFObject[];
  private readonly now = new Map<PDFObject, PDFRef>();

  constructor(
    private readonly out: PDFDocument,
    { config, groups }: Source,
    arrived: ReadonlyMap<number, PDFRef>,
    private readonly isNameless: boolean,
  ) {
    for (const [was, { number, isOn }] of groups) {
      const ref = arrived.get(number);
      if (!ref) continue;
      this.now.set(was, ref);
      this.refs.push(ref);
      (isOn ? this.on : this.off).push(ref);
    }
    this.order = config ? this.inOrder(config, listIn(config, 'Order')) : [];
    this.oneAtATime = listIn(config, 'RBGroups').flatMap(list => {
      const together = this.those(config?.context.lookup(list));
      return together.length > 1 ? [out.context.obj(together)] : [];
    });
    this.locked = this.those(config?.lookup(name('Locked')));
    this.events = listIn(config, 'AS').flatMap(one => this.event(config?.context.lookup(one)));
  }

  private those(list: PDFObject | undefined): PDFRef[] {
    return list instanceof PDFArray ? list.asArray().flatMap(was => this.now.get(was) ?? []) : [];
  }

  /** The tree that a reader lists the layers in: a list behind a group stands under it, and one that begins with words has them as its heading. */
  private inOrder(config: PDFDict, items: readonly PDFObject[], depth = 0): PDFObject[] {
    const { context } = config;
    return items.flatMap((item, i): PDFObject[] => {
      const group = this.now.get(item);
      if (group) return [group];
      const list = context.lookup(item);
      if (!(list instanceof PDFArray) || depth > DEEPEST) return [];
      const [first, ...rest] = list.asArray();
      const heading = context.lookup(first);
      const isHeaded = heading instanceof PDFString || heading instanceof PDFHexString;
      const inside = this.inOrder(config, isHeaded ? rest : list.asArray(), depth + 1);
      if (!inside.length) return [];
      if (isHeaded) return this.isNameless ? inside : [this.out.context.obj([heading.clone(), ...inside])];
      // Without the group that it stood under it would stand under the one before.
      return this.now.has(items[i - 1]) ? [this.out.context.obj(inside)] : inside;
    });
  }

  private event(said: PDFObject | undefined): PDFObject[] {
    if (!(said instanceof PDFDict)) return [];
    const event = Object.keys(EVENTS).find(known => said.lookup(name('Event')) === name(known));
    const groups = this.those(said.lookup(name('OCGs')));
    const categories = listIn(said, 'Category').filter(category => category instanceof PDFName && (!this.isNameless || category.decodeText() in EVENTS));
    return event && groups.length && categories.length ? [this.out.context.obj({ Event: event, OCGs: groups, Category: categories })] : [];
  }
}
