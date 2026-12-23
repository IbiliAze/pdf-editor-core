////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { LineCapStyle, rgb } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Point } from '../../document';
import { BASELINE_RATIO, colorOf, drawDisplayText, widthOf } from '../../export';
import type { ExportCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { AREA_WASH, AS_DRAWN, layMeasure, MEASURE_FONT, measureInWords, type MeasureElement } from '../domain/measure';
////////////////////////////////////////////////////////////////////////////////////////??

/** Its lines, and its number as the screen has it, as part of the page. */
export const drawMeasure = async (el: MeasureElement, ctx: ExportCtx): Promise<void> => {
  const text = measureInWords(el, ctx.state.parts.measure ?? AS_DRAWN);
  const font = await ctx.embedFont(MEASURE_FONT, text ?? '');
  const { stroke, ends, label } = layMeasure(el, text, (words, size) => widthOf(font, words, size), ctx.window);
  const color = colorOf(el.color);

  /** pdf-lib counts the places of a path downwards. */
  const place = ({ x, y }: Point): string => {
    const [px, py] = ctx.toPdf(x, y);
    return `${px.toFixed(3)} ${(0 - py).toFixed(3)}`;
  };
  const pathOf = (points: readonly Point[]): string => `M ${points.map(place).join(' L ')}`;
  const isArea = el.points.length > 2;
  ctx.page.drawSvgPath([...ends, el.points].map(pathOf).join(' ') + (isArea ? ' Z' : ''), {
    x: 0,
    y: 0,
    borderColor: color,
    borderWidth: stroke / ctx.unit,
    borderLineCap: LineCapStyle.Butt,
    ...(isArea && { color, opacity: AREA_WASH, borderOpacity: 1 }),
  });

  if (!label) return;
  const { ground, x, baseline } = label;
  ctx.page.drawRectangle({ ...ctx.rectToPdf(ground.x, ground.y, ground.w, ground.h), color: rgb(1, 1, 1) });
  drawDisplayText(ctx, label.text, { x, y: baseline - el.size * BASELINE_RATIO, size: el.size, font, color: el.color });
};
