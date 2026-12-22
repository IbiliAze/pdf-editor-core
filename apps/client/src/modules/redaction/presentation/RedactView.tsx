////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { RenderCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { RedactElement } from '../domain/redactElement';
////////////////////////////////////////////////////////////////////////////////////////??

const RedactView = ({ el, ctx }: { el: RedactElement; ctx: RenderCtx }) => (
  <div
    className={`el-redact${ctx.selected ? ' selected' : ''}`}
    title="This area is removed from the exported file"
    style={{ left: el.x * ctx.zoom, top: el.y * ctx.zoom, width: el.w * ctx.zoom, height: el.h * ctx.zoom }}
    onPointerDown={event => ctx.on.pointerDown(event, el)}
  />
);

export default RedactView;
