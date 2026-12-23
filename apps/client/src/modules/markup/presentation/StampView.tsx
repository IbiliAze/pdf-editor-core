////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { RenderCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { StampElement } from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { boundsOfStamp } from '../infrastructure/stampOnScreen';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './markup.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import StampDrawing from './StampDrawing';
////////////////////////////////////////////////////////////////////////////////////////??

const StampView = ({ el, ctx }: { el: StampElement; ctx: RenderCtx }) => {
  const { x, y } = boundsOfStamp(el);
  return (
    <StampDrawing
      stamp={el}
      scale={ctx.zoom}
      className={`${classes.movable} ${classes.stamp}`}
      data-selected={ctx.selected || undefined}
      style={{ left: x * ctx.zoom, top: y * ctx.zoom }}
      onPointerDown={event => ctx.on.pointerDown(event, el)}
      onDoubleClick={event => {
        event.stopPropagation();
        ctx.on.doubleClick(event, el);
      }}
    />
  );
};

export default StampView;
