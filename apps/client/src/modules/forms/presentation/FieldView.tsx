////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { normRect, useDocument, usePageElements } from '../../document';
import { useEditor, type RenderCtx } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { isRemoved, redactedParts } from '../application/covered';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { asFormField, FRAME_COLOR, FRAME_WIDTH, hintOf, isTicked, type FieldElement } from '../domain/fieldElement';
import { asText, currentValue, isChosen } from '../domain/fields';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './FieldView.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { boxOf } from './boxOf';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is in it, as it is in the file, where nothing lies over it to be filled in. */
const Written = ({ el, zoom }: { el: FieldElement; zoom: number }) => {
  const field = asFormField(el);
  const value = useDocument(s => currentValue(field, s.formValues));
  const { left: _left, top: _top, ...box } = boxOf(field, zoom);
  const isOn = isTicked(el) && isChosen(field, value);
  const mark = el.kind === 'radio' ? <span className={classes.dot} /> : '✓';
  return (
    <span className={classes.written} data-tick={isTicked(el) || undefined} data-lines={el.multiline || undefined} style={box}>
      {isTicked(el) ? isOn && mark : asText(value)}
    </span>
  );
};

/**
 * A field that was added, as a thing on the page: what is pressed to select it and dragged to move it. What it is filled in
 * with lies over it, where the fields of the file have theirs too.
 */
const FieldView = ({ el, ctx }: { el: FieldElement; ctx: RenderCtx }) => {
  const showFields = useEditor(s => s.showFields);
  const onPage = usePageElements(el.pageId);
  // One that is still being drawn has no number yet, and nothing over it.
  const isLive = !el.id;
  const { x, y, w, h } = normRect({ x: el.x, y: el.y, w: el.w, h: el.h });
  const shown = { elementId: el.id, rect: { x, y, w, h } };
  const isGone = !isLive && isRemoved(shown, redactedParts(shown, onPage));
  const isWritten = !isLive && !showFields && !isGone;

  return (
    <div
      className={classes.box}
      data-kind={el.kind}
      data-live={isLive || undefined}
      data-selected={ctx.selected || undefined}
      style={{
        left: x * ctx.zoom,
        top: y * ctx.zoom,
        width: w * ctx.zoom,
        height: h * ctx.zoom,
        ...(isWritten && el.frame && { boxShadow: `inset 0 0 0 ${FRAME_WIDTH * ctx.zoom}px ${FRAME_COLOR}` }),
      }}
      onPointerDown={event => ctx.on.pointerDown(event, el)}
      onDoubleClick={event => {
        event.stopPropagation();
        ctx.on.doubleClick(event, el);
      }}
    >
      {isLive && <span className={classes.hint}>{hintOf(el)}</span>}
      {isWritten && <Written el={el} zoom={ctx.zoom} />}
    </div>
  );
};

export default FieldView;
