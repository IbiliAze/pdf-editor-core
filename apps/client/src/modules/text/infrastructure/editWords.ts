////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { measureText, wrapLines, type FontSpec, type Line } from '../../document';
import type { HiddenArea, TextLookup, Words } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { BlockEditElement, EditElement } from '../domain/edits';
////////////////////////////////////////////////////////////////////////////////////////??

const under = ({ angle, top, height }: Line, x: number, w: number): HiddenArea => ({ x, y: top, w, h: height, angle });

/** How far a changed line reaches: its beginning may be the old one, as it was. */
const reachOf = (el: EditElement, line: Line): number =>
  (el.coverOffset ?? 0) + measureText(el.text.slice(el.keep ?? 0), el.size ?? line.fontHeight, el.font ?? line.font);

/**
 * How much longer the words may be in the file than they are measured here. A change is set in the document's own font where
 * that has the letters, and here in one that stands in for it.
 */
const LONGER = 1.5;

/** What a changed line says now. */
export const editWords = (el: EditElement, { linesById }: TextLookup): Words[] => {
  const line = linesById[el.lineId];
  if (!line || !el.text.trim()) return [];
  const { x, top, height, baseline, angle } = line;
  const width = reachOf(el, line);
  const within = { x, y: top, w: Math.max(line.width, width * LONGER), h: height };
  return [{ text: el.text, x, width, baseline, size: el.size ?? line.fontHeight, bold: (el.font ?? line.font).bold, angle, within }];
};

/** What it said before, and whatever the new words reach over. */
export const editHides = (el: EditElement, { linesById }: TextLookup): HiddenArea[] => {
  const line = linesById[el.lineId];
  return line ? [under(line, line.x, Math.max(line.width, reachOf(el, line)))] : [];
};

interface Row {
  text: string;
  width: number;
  /** Where it stands under the first row. */
  down: number;
}

const rowsOf = (el: BlockEditElement, { blocksById, linesById }: TextLookup) => {
  const block = blocksById[el.blockId];
  const first = block && linesById[block.lineIds[0]];
  if (!first) return null;
  const font: FontSpec = el.font ?? block.font;
  const size = el.size ?? block.fontHeight;
  const widthOf = (text: string): number => measureText(text, size, font);
  const rows = wrapLines(el.text, block.width, widthOf).map((text, i): Row => ({ text, width: widthOf(text), down: i * (el.pitch ?? block.pitch) }));
  return { block, first, font, size, rows };
};

export const blockEditWords = (el: BlockEditElement, lookup: TextLookup): Words[] => {
  const laid = rowsOf(el, lookup);
  if (!laid) return [];
  const { block, first, font, size, rows } = laid;
  const indent = (width: number): number => ({ left: 0, center: (block.width - width) / 2, right: block.width - width })[block.align];
  const within = { x: block.x, y: block.top, w: block.width, h: Math.max(block.height, rows.length * (el.pitch ?? block.pitch) * LONGER) };
  return rows.flatMap(({ text, width, down }) =>
    text.trim() ? [{ text, x: block.x + indent(width), width, baseline: first.baseline + down, size, bold: font.bold, angle: block.angle, within }] : [],
  );
};

/** The lines it stands in place of, and the rows it needs beyond them. */
export const blockEditHides = (el: BlockEditElement, lookup: TextLookup): HiddenArea[] => {
  const laid = rowsOf(el, lookup);
  if (!laid) return [];
  const { block, first, rows } = laid;
  const old = block.lineIds.flatMap(id => (lookup.linesById[id] ? [under(lookup.linesById[id], lookup.linesById[id].x, lookup.linesById[id].width)] : []));
  const more = rows.slice(old.length).map((_, i) => ({ ...under(first, block.x, block.width), y: first.top + (old.length + i) * block.pitch }));
  return [...old, ...more];
};
