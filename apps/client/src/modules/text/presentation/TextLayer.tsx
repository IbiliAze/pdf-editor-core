////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMemo } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, windowOf, type EditorElement, type Line, type PageText } from '../../document';
import { useEditor, type PageLayerProps } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { openLine } from '../application/tools';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './text.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { frameBoxStyle } from './frame';
import { BlockEditor, LineEditor } from './editors';
////////////////////////////////////////////////////////////////////////////////////////??

/** Small print still needs something a finger can hit. */
const MIN_HIT = 9;
const PAD = 2;

const LineHit = ({
  line,
  zoom,
  mode,
  onActivate,
}: {
  line: Line;
  zoom: number;
  mode: 'line' | 'block';
  onActivate: (line: Line, caretAt?: number) => void;
}) => {
  const height = Math.max(line.height + PAD * 2, MIN_HIT / zoom);
  return (
    <div
      className={classes.hit}
      data-line={mode}
      title={mode === 'block' ? 'Click to edit this paragraph' : 'Click to edit this text'}
      style={frameBoxStyle(line, line.x - PAD, line.top + line.height / 2 - height / 2, zoom, line.width + PAD * 2, height)}
      onPointerDown={event => {
        // Otherwise the browser moves the focus as well, and the editor this opens closes at once.
        event.preventDefault();
        event.stopPropagation();
        // Measured in the box itself, so a line at an angle needs no more than one that is not.
        const { offsetX } = event.nativeEvent;
        onActivate(line, Number.isFinite(offsetX) ? line.x - PAD + offsetX / zoom : undefined);
      }}
      onMouseDown={event => event.preventDefault()}
    />
  );
};

/** The lines that were changed, alone or with their paragraph. They are pressed through what covers them. */
const changedLines = (elements: EditorElement[], text: PageText | undefined): Set<string> =>
  new Set(
    elements.flatMap(el =>
      el.type === 'edit' ? [el.lineId] : el.type === 'blockedit' ? (text?.blocks.find(block => block.id === el.blockId)?.lineIds ?? []) : [],
    ),
  );

/** Whether nobody sees any of it, because all of it is on a layer of the file that is off. */
const isOff = ({ spans }: Line): boolean => spans.every(({ str, off }) => str.split('').every((letter, i) => !letter.trim() || off?.[i]));

/** Over the page's own words: what is pressed to change them, and what they are changed in. */
const TextLayer = ({ page, elements, canvasRef }: PageLayerProps) => {
  const zoom = useEditor(s => s.zoom);
  const mode = useEditor(s => (s.tool === 'edittext' ? 'line' : s.tool === 'editpara' ? 'block' : null));
  const session = useEditor(s => s.session);
  const text = useDocument(s => s.pageText[page.id]);
  const changed = useMemo(() => changedLines(elements, text), [elements, text]);

  const line = session?.kind === 'line' ? text?.lines.find(({ id }) => id === session.lineId) : undefined;
  const block = session?.kind === 'block' ? text?.blocks.find(({ id }) => id === session.blockId) : undefined;
  // What was recognised is no text of the file: there is a picture of it, and nothing to rewrite.
  const own = (text?.lines ?? []).filter(({ recognised }) => !recognised);
  const pressable = mode && session?.kind !== 'line' ? own.filter(line => !changed.has(line.id) && (mode === 'line' || line.blockId) && !isOff(line)) : [];

  return (
    <>
      {mode &&
        pressable.map(hit => (
          <LineHit key={hit.id} line={hit} zoom={zoom} mode={mode} onActivate={(at, caret) => openLine(at, canvasRef.current, windowOf(page), caret)} />
        ))}
      {line && session?.kind === 'line' && <LineEditor session={session} line={line} zoom={zoom} />}
      {block && session?.kind === 'block' && (
        <BlockEditor session={session} block={block} firstLine={text?.lines.find(({ id }) => id === block.lineIds[0])} zoom={zoom} />
      )}
    </>
  );
};

export default TextLayer;
