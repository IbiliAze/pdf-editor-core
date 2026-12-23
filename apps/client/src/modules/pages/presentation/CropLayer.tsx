////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useEditor, type PageLayerProps } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { CROP_TOOL, useCropping } from '../application/crop';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Grip } from '../domain/crop';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './CropLayer.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** Where on the frame each handle is, across and down. */
const HANDLES: [grip: Grip, across: number, down: number][] = [
  ['nw', 0, 0],
  ['n', 50, 0],
  ['ne', 100, 0],
  ['e', 100, 50],
  ['se', 100, 100],
  ['s', 50, 100],
  ['sw', 0, 100],
  ['w', 0, 50],
];

/**
 * The frame on a page while the crop tool is in hand: the one that is being drawn, or else the crop that the page has. It
 * is for a pointer. Whoever has none sets the margins in the dialog, which the palette and the Pages panel open.
 */
const CropLayer = ({ page }: PageLayerProps) => {
  const inHand = useEditor(s => s.tool === CROP_TOOL);
  const zoom = useEditor(s => s.zoom);
  const drawn = useCropping(s => (s.frame?.page === page ? s.frame.rect : null));
  if (!inHand) return null;

  const frame = drawn ?? page.crop;
  return (
    <div className={classes.layer} data-crop-layer aria-hidden>
      {frame && (
        <div className={classes.frame} style={{ left: frame.x * zoom, top: frame.y * zoom, width: frame.w * zoom, height: frame.h * zoom }}>
          {HANDLES.map(([grip, across, down]) => (
            <span key={grip} className={classes.handle} data-grip={grip} style={{ left: `${across}%`, top: `${down}%` }} />
          ))}
        </div>
      )}
    </div>
  );
};

export default CropLayer;
