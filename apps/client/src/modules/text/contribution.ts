////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconEdit } from '@eightmile/icons/dynamic';
import { createElement } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { FontSpec, TextStyle } from '../document';
import type { Contribution, ElementKind, SessionKind } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { forgetText, textReader } from './application/readPageText';
import { commitBlockSession, commitLineSession } from './application/sessions';
import { textTool } from './application/tools';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { BlockEditElement, BlockSession, EditElement, LineSession } from './domain/edits';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawBlockEdit, drawEdit } from './infrastructure/drawEdits';
import { blockEditHides, blockEditWords, editHides, editWords } from './infrastructure/editWords';
import { forgetFonts } from './infrastructure/originalFont';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { IconParagraph } from '../../components/icons';
import { BlockEditCover, EditCover } from './presentation/covers';
import TextLayer from './presentation/TextLayer';
////////////////////////////////////////////////////////////////////////////////////////??

/** A size as the style panel shows it. What a file gives is often 11.9552. */
const inTenths = (size: number): number => Math.round(size * 10) / 10;

const fontOf = ({ family, bold, italic }: FontSpec): FontSpec => ({ family, bold, italic });

/** What a change of style does to text that was changed. What is not touched goes on being the document's own. */
const restyled = <E extends EditElement | BlockEditElement>(el: E, patch: Partial<TextStyle>, shown: TextStyle): E => ({
  ...el,
  font: fontOf({ ...shown, ...patch }),
  ...(patch.size === undefined ? {} : { size: patch.size }),
  ...(patch.color === undefined ? {} : { color: patch.color }),
});

const editKind: ElementKind<EditElement> = {
  type: 'edit',
  pinned: true,
  pageText: true,
  layer: 10,
  render: (el, ctx) => createElement(EditCover, { el, ctx }),
  draw: drawEdit,
  words: editWords,
  hides: editHides,
  bounds: (el, { linesById }) => {
    const line = linesById[el.lineId];
    return line ? { x: line.x, y: line.top, w: line.width, h: line.height } : null;
  },
  style: (el, text) => {
    const line = text?.lines.find(({ id }) => id === el.lineId);
    return { ...(el.font ?? line?.font), color: el.color, ...(line ? { size: inTenths(el.size ?? line.fontHeight) } : {}) };
  },
  restyle: restyled,
};

const blockEditKind: ElementKind<BlockEditElement> = {
  type: 'blockedit',
  pinned: true,
  pageText: true,
  layer: 10,
  render: (el, ctx) => createElement(BlockEditCover, { el, ctx }),
  draw: drawBlockEdit,
  words: blockEditWords,
  hides: blockEditHides,
  bounds: (el, { blocksById }) => {
    const block = blocksById[el.blockId];
    return block ? { x: block.x, y: block.top, w: block.width, h: block.height } : null;
  },
  style: (el, text) => {
    const block = text?.blocks.find(({ id }) => id === el.blockId);
    return { ...(el.font ?? block?.font), color: el.color, ...(block ? { size: inTenths(el.size ?? block.fontHeight) } : {}) };
  },
  restyle: restyled,
};

const typing = <S extends LineSession | BlockSession>(kind: S['kind'], commit: (session: S) => void): SessionKind<S> => ({
  kind,
  commit,
  style: ({ font, size, color }) => ({ ...fontOf(font), size: inTenths(size), color }),
  restyle: (session, patch) => ({
    ...session,
    font: fontOf({ ...session.font, ...patch }),
    size: patch.size ?? session.size,
    color: patch.color ?? session.color,
  }),
});

export const text: Contribution = {
  name: 'text',
  elements: [editKind, blockEditKind],
  sessions: [typing('line', commitLineSession), typing('block', commitBlockSession)],
  pageLayers: [{ name: 'text', order: 40, Component: TextLayer }],
  pageReaders: [textReader],
  onDocumentClosed: () => {
    forgetText();
    forgetFonts();
  },
  tools: [
    {
      id: 'edittext',
      label: 'Edit text',
      icon: IconEdit,
      group: 'text',
      order: 10,
      task: 'edit-text',
      behaviour: textTool,
      hint: 'Click any line to rewrite it. Enter applies, Esc cancels, an empty box erases the line.',
    },
    {
      id: 'editpara',
      label: 'Edit paragraph',
      icon: IconParagraph,
      group: 'text',
      order: 11,
      behaviour: textTool,
      hint: 'Click a paragraph to edit it as one block. The text re-wraps inside the original column width. Cmd/Ctrl+Enter applies.',
    },
  ],
};
