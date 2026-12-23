////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Slider, Switch } from '@mantine/core';
import { IconMinus, IconPlus } from '@eightmile/icons/dynamic';
import { memo, useDeferredValue, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useComparison, type Compared, type Sheet } from '../application/comparison';
import { goTo } from '../application/goTo';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Change } from '../domain/change';
import { pairName, type Later } from '../domain/describe';
import type { PagePair } from '../domain/pairing';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './PageViews.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PageCanvas from './PageCanvas';
////////////////////////////////////////////////////////////////////////////////////////??

export type Way = 'beside' | 'over';
type Role = 'earlier' | 'later';

const ROLES: readonly Role[] = ['earlier', 'later'];
const NAMES: Record<Role, string> = { earlier: 'Earlier', later: 'Later' };
/** How wide the pages are, in parts of the room there is. */
const SIZES = [1, 1.5, 2, 3, 4];

interface Mark {
  id: string;
  box: Rect;
}

/** Where on the pages of one document something has changed. */
const marksOf = (changes: readonly Change[], side: Later): Map<number, Mark[]> => {
  const marks = new Map<number, Mark[]>();
  for (const { id, [side]: part } of changes)
    for (const { page, boxes } of part?.places ?? []) if (boxes.length) marks.set(page, [...(marks.get(page) ?? []), ...boxes.map(box => ({ id, box }))]);
  return marks;
};

const percent = (part: number, all: number): string => `${(part / all) * 100}%`;

const Marks = ({ marks, sheet, role }: { marks: readonly Mark[]; sheet: Sheet; role: Role }) => {
  // Only the pages that it is on, or was, have to be made anew when another is gone to.
  const current = useComparison(s => (marks.some(({ id }) => id === s.current) ? s.current : null));
  return marks.map(({ id, box }, i) => (
    // The list says the same in words and is reached by the keyboard. These are for the pointer.
    <span
      key={`${id} ${i}`}
      aria-hidden
      className={classes.mark}
      data-role={role}
      data-current={id === current || undefined}
      style={{ left: percent(box.x, sheet.width), top: percent(box.y, sheet.height), width: percent(box.w, sheet.width), height: percent(box.h, sheet.height) }}
      onClick={() => goTo(id)}
    />
  ));
};

const NO_MARKS: readonly Mark[] = [];
const NO_CHANGES: Change[] = [];

interface RowProps {
  row: number;
  pair: PagePair;
  way: Way;
  later: Later;
  docs: Record<Later, Compared>;
  marks: Record<Later, Map<number, Mark[]>>;
}

/** Two pages that belong beside each other. */
const PairRow = memo(function PairRow({ row, pair, way, later, docs, marks }: RowProps) {
  const sides: Record<Role, Later> = { earlier: later === 'a' ? 'b' : 'a', later };
  const pages = ROLES.flatMap(role => {
    const { [sides[role]]: index } = pair;
    const { [sides[role]]: own } = docs;
    return index === null ? [] : [{ role, side: sides[role], index, own, sheet: own.sheets[index] }];
  });
  const [widest, highest] = [Math.max(...pages.map(({ sheet }) => sheet.width)), Math.max(...pages.map(({ sheet }) => sheet.height))];
  const sizeIn = ({ sheet }: { sheet: Sheet }) => ({ width: percent(sheet.width, widest), height: percent(sheet.height, highest) });
  type Shown = (typeof pages)[number];
  const picture = ({ role, index, own }: Shown) => <PageCanvas doc={own.doc} index={index} name={`Page ${index + 1} of the ${role} PDF`} />;
  const marked = ({ role, side, index, sheet }: Shown) => <Marks marks={marks[side].get(index) ?? NO_MARKS} sheet={sheet} role={role} />;

  return (
    <section className={classes.row} data-row={row} aria-label={pairName(pair, later)}>
      <h3 className={classes.name}>{pairName(pair, later)}</h3>
      {way === 'over' ? (
        <div className={classes.pile} style={{ aspectRatio: `${widest} / ${highest}` }}>
          {pages.map(page => (
            <div key={page.role} className={classes.layer} data-role={pages.length > 1 ? page.role : undefined} style={sizeIn(page)}>
              {picture(page)}
            </div>
          ))}
          {/* Over both, so that they are neither paler nor darker than they are. */}
          {pages.map(page => (
            <div key={`marks ${page.role}`} className={classes.marks} data-sheet={`${page.side}-${page.index}`} style={sizeIn(page)}>
              {marked(page)}
            </div>
          ))}
        </div>
      ) : (
        <div className={classes.beside}>
          {ROLES.map(role => {
            const page = pages.find(own => own.role === role);
            return page ? (
              <div
                key={role}
                className={classes.page}
                data-sheet={`${page.side}-${page.index}`}
                style={{ width: percent(page.sheet.width, widest), aspectRatio: `${page.sheet.width} / ${page.sheet.height}` }}
              >
                {picture(page)}
                {marked(page)}
              </div>
            ) : (
              <p key={role} className={classes.none}>
                The {role} PDF has no such page.
              </p>
            );
          })}
        </div>
      )}
    </section>
  );
});

/** The pages of both documents in one scroll, beside or over each other. */
export default function PageViews({ way, isShown }: { way: Way; isShown: boolean }) {
  const { a, b, later, pairs, changes, current, went } = useComparison();
  const scroller = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(1);
  const [blend, setBlend] = useState(50);
  const [isColoured, setColoured] = useState(false);
  const blendId = useId();
  const marked = useDeferredValue(changes, NO_CHANGES);
  const marks = useMemo(() => ({ a: marksOf(marked, 'a'), b: marksOf(marked, 'b') }), [marked]);
  const docs = useMemo(() => a && b && { a, b }, [a, b]);

  // What was gone to is put in the middle, in the same moment in which it is marked.
  const target = useRef(changes);
  target.current = changes;
  useLayoutEffect(() => {
    const { current: desk } = scroller;
    const change = target.current.find(({ id }) => id === current);
    if (!desk || !change || !isShown) return;
    const part = change[later] ?? change[later === 'a' ? 'b' : 'a'];
    const place = part?.places[0];
    const side = part === change.a ? 'a' : 'b';
    const box = place?.boxes[0];
    const sheet = place && desk.querySelector(`[data-sheet="${side}-${place.page}"]`);
    const from = desk.getBoundingClientRect();
    const own = (sheet && box ? sheet : desk.querySelector(`[data-row="${change.row}"]`))?.getBoundingClientRect();
    if (!own) return;
    if (!box) {
      desk.scrollTo({ top: desk.scrollTop + own.top - from.top - 48 });
      return;
    }
    const scale = own.width / ((side === 'a' ? a : b)?.sheets[place?.page ?? 0].width ?? 1);
    desk.scrollTo({
      top: desk.scrollTop + own.top - from.top + (box.y + box.h / 2) * scale - desk.clientHeight / 2,
      left: desk.scrollLeft + own.left - from.left + (box.x + box.w / 2) * scale - desk.clientWidth / 2,
    });
  }, [current, went, later, way, isShown, a, b]);

  if (!a || !b || !docs) return null;
  const names: Record<Role, string> = later === 'a' ? { earlier: b.name, later: `${a.name} (open now)` } : { earlier: `${a.name} (open now)`, later: b.name };
  const step = (by: 1 | -1): void => setSize(SIZES[SIZES.indexOf(size) + by] ?? size);

  return (
    <>
      <div className={classes.bar}>
        {way === 'over' && (
          <div className={classes.over}>
            {!isColoured && (
              <div className={classes.blend}>
                <span id={blendId} className={classes.unseen}>
                  How much of the later PDF is shown over the earlier one
                </span>
                <span aria-hidden>Earlier</span>
                <Slider className={classes.slider} size="sm" label={null} thumbProps={{ 'aria-labelledby': blendId }} value={blend} onChange={setBlend} />
                <span aria-hidden>Later</span>
              </div>
            )}
            <Switch size="xs" label="In two colours" checked={isColoured} onChange={event => setColoured(event.currentTarget.checked)} />
          </div>
        )}
        <div className={classes.sizes} role="group" aria-label="Zoom">
          <ActionIcon aria-label="Zoom out" title="Zoom out" disabled={size === SIZES[0]} onClick={() => step(-1)}>
            <IconMinus size={18} aria-hidden />
          </ActionIcon>
          <span className={classes.size}>{Math.round(size * 100)}%</span>
          <ActionIcon aria-label="Zoom in" title="Zoom in" disabled={size === SIZES.at(-1)} onClick={() => step(1)}>
            <IconPlus size={18} aria-hidden />
          </ActionIcon>
        </div>
      </div>
      {/* It scrolls, so the keyboard has to reach it. */}
      <div ref={scroller} data-scroller className={classes.scroller} tabIndex={0} role="group" aria-label="The pages of both PDFs">
        <div
          className={classes.rows}
          data-way={way}
          data-coloured={(way === 'over' && isColoured) || undefined}
          style={{ '--compare-size': size, '--compare-blend': isColoured ? 1 : blend / 100 } as CSSProperties}
        >
          <div className={classes.names}>
            {ROLES.map(role => (
              <p key={role} className={classes.document} data-role={role}>
                <span className={classes.role}>{NAMES[role]}</span> <span className={classes.file}>{names[role]}</span>
              </p>
            ))}
          </div>
          {pairs.map((pair, row) => (
            <PairRow key={`${pair.a} ${pair.b}`} row={row} pair={pair} way={way} later={later} docs={docs} marks={marks} />
          ))}
        </div>
      </div>
    </>
  );
}
