////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, CloseButton, NativeSelect } from '@mantine/core';
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, type Point } from '../../document';
import { DeskFoot, STYLE_PANEL, useEditor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { finishMeasuring, giveUpMeasuring, MEASURE_TOOL, moveCross, placeCorner, setScale, takeCornerBack, useMeasuring } from '../application/measuring';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { AS_DRAWN, distanceInWords, LENGTH_UNITS, measureInWords, type LengthUnit, type MeasureElement } from '../domain/measure';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './MeasureBar.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import NumberField from '../../../components/NumberField';
////////////////////////////////////////////////////////////////////////////////////////??

const ARROWS: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const FAR = 10;

/** Does what a key means while an area is measured. Whether it means something. */
const press = ({ key, shiftKey }: KeyboardEvent): boolean => {
  const arrow = ARROWS[key];
  const step = shiftKey ? FAR : 1;
  if (arrow) moveCross(arrow[0] * step, arrow[1] * step);
  else if (key === 'Enter' && useMeasuring.getState().isByKeys) placeCorner();
  else if (key === 'Enter') finishMeasuring();
  else if (key === 'Backspace') takeCornerBack();
  else return false;
  return true;
};

const useKeys = (isOpen: boolean): void => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') giveUpMeasuring();
      // A button or a field that has the focus gets its own keys.
      else if ((event.target as Element).closest?.('button, input, select, textarea, [role="dialog"]') || !press(event)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [isOpen]);
};

/** The side that is being drawn. A finger leaves none behind, so after a tap it is the one to the corner that was set. */
const sideOf = ({ points }: MeasureElement): [Point, Point] | null => {
  const [before, last, now] = [points.at(-3), points.at(-2), points[points.length - 1]];
  const isOnCorner = last?.x === now.x && last.y === now.y;
  const from = isOnCorner ? before : last;
  return from ? [from, now] : null;
};

/** How far the area has come, and its end. */
const Progress = ({ area }: { area: MeasureElement }) => {
  const scale = useDocument(s => s.parts.measure) ?? AS_DRAWN;
  const corners = area.points.length - 1;
  const side = sideOf(area);
  const inside = measureInWords(area, scale);
  const next = corners ? 'Press the next corner.' : 'Move the cross with the arrow keys. Enter sets a corner.';
  return (
    <>
      <span className={classes.words} aria-live="polite">
        {side ? `Side ${distanceInWords(...side, scale)}` : next}
        {inside && ` · Area ${inside}`}
      </span>
      {corners > 0 && (
        <Button size="xs" disabled={corners < 2} title="Or press the first corner again" onClick={finishMeasuring}>
          Finish
        </Button>
      )}
      <CloseButton size="sm" aria-label="Give up this measurement" title="Give up this measurement" onClick={giveUpMeasuring} />
    </>
  );
};

const LEAST = 0.001;
const MOST = 1_000_000;

const Length = ({ about, value, unit, change }: { about: string; value: number; unit: LengthUnit; change: (value: number, unit: LengthUnit) => void }) => (
  <span className={classes.length}>
    <NumberField
      aria-label={about}
      hideControls
      allowDecimal
      decimalScale={3}
      className={classes.number}
      min={LEAST}
      max={MOST}
      value={value}
      onNumber={number => change(number, unit)}
    />
    <NativeSelect
      size="xs"
      aria-label={`${about}, unit`}
      className={classes.unit}
      data={LENGTH_UNITS}
      value={unit}
      onChange={event => change(value, event.currentTarget.value as LengthUnit)}
    />
  </span>
);

/** What the page is a drawing of. */
const ScaleFields = () => {
  const { paper, paperUnit, real, realUnit } = useDocument(s => s.parts.measure) ?? AS_DRAWN;
  return (
    <>
      <Length about="Length on the page" value={paper} unit={paperUnit} change={(value, unit) => setScale({ paper: value, paperUnit: unit })} />
      <span className={classes.words}>on the page is</span>
      <Length about="Length in reality" value={real} unit={realUnit} change={(value, unit) => setScale({ real: value, realUnit: unit })} />
    </>
  );
};

/** Under the pages while the measuring tool is in hand: the scale, or the area that is being measured. */
const MeasureBar = () => {
  const inHand = useEditor(s => s.tool === MEASURE_TOOL);
  // What the tool does is said in the same place first, unless the style panel says it.
  const isIntroduced = useEditor(s => s.introduced === MEASURE_TOOL && s.panel !== STYLE_PANEL);
  const area = useEditor(s => (s.liveDraw?.type === 'measure' && s.liveDraw.open ? s.liveDraw : null));
  const pages = useDocument(s => s.pages);
  useKeys(area !== null);

  // Its corners are places on a page as it was then: one that was turned or taken out since has them no more.
  useEffect(() => giveUpMeasuring, [pages]);

  if (!inHand || !pages.length || (isIntroduced && !area)) return null;
  return (
    <DeskFoot>
      <div role="group" aria-label={area ? 'Measuring' : 'Scale'} className={`${classes.bar} ${glass.raised}`} data-measuring={area ? true : undefined}>
        {area ? <Progress area={area} /> : <ScaleFields />}
      </div>
    </DeskFoot>
  );
};

export default MeasureBar;
