////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { RenderCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { RedactElement } from '../domain/redactElement';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './RedactView.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const RedactView = ({ el, ctx }: { el: RedactElement; ctx: RenderCtx }) => (
  <div
    className={classes.redaction}
    data-selected={ctx.selected || undefined}
    title="This area is removed from the exported file"
    style={{ left: el.x * ctx.zoom, top: el.y * ctx.zoom, width: el.w * ctx.zoom, height: el.h * ctx.zoom }}
    onPointerDown={event => ctx.on.pointerDown(event, el)}
  />
);

export default RedactView;
