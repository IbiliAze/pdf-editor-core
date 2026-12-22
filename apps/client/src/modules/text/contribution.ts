////////////////////////////////////////////////////////////////////////////////??PACKAGES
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
import { forgetFonts } from './infrastructure/originalFont';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { BlockEditCover, EditCover } from './presentation/covers';
import TextLayer from './presentation/TextLayer';
////////////////////////////////////////////////////////////////////////////////////////??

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
  bounds: (el, { linesById }) => {
    const line = linesById[el.lineId];
    return line ? { x: line.x, y: line.top, w: line.width, h: line.height } : null;
  },
  style: (el, text) => {
    const line = text?.lines.find(({ id }) => id === el.lineId);
    return { ...(el.font ?? line?.font), color: el.color, ...(line ? { size: Math.round(el.size ?? line.fontHeight) } : {}) };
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
  bounds: (el, { blocksById }) => {
    const block = blocksById[el.blockId];
    return block ? { x: block.x, y: block.top, w: block.width, h: block.height } : null;
  },
  style: (el, text) => {
    const block = text?.blocks.find(({ id }) => id === el.blockId);
    return { ...(el.font ?? block?.font), color: el.color, ...(block ? { size: Math.round(el.size ?? block.fontHeight) } : {}) };
  },
  restyle: restyled,
};

const typing = <S extends LineSession | BlockSession>(kind: S['kind'], commit: (session: S) => void): SessionKind<S> => ({
  kind,
  commit,
  style: ({ font, size, color }) => ({ ...fontOf(font), size: Math.round(size), color }),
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
      icon: 'T',
      group: 'text',
      order: 10,
      task: 'edit-text',
      behaviour: textTool,
      hint: 'Click any line to rewrite it. Enter applies, Esc cancels, an empty box erases the line.',
    },
    {
      id: 'editpara',
      label: 'Edit paragraph',
      icon: '¶',
      group: 'text',
      order: 11,
      behaviour: textTool,
      hint: 'Click a paragraph to edit it as one block. The text re-wraps inside the original column width. Cmd/Ctrl+Enter applies.',
    },
  ],
};
