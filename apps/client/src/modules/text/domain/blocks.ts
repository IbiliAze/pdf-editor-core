////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Line, TextBlock } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { norm360 } from './lines';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Group consecutive lines into paragraphs that can be re-flowed as a unit.
 * Lines must share an angle, sit within 1.6 line heights of each other, keep a
 * consistent font size, and line up on the left edge or on their centres.
 */
export function groupIntoBlocks(lines: Line[]): TextBlock[] {
  const byAngle = new Map<number, Line[]>();
  for (const l of lines) {
    const key = Math.round(norm360(l.angle));
    const list = byAngle.get(key);
    if (list) list.push(l);
    else byAngle.set(key, [l]);
  }

  const blocks: TextBlock[] = [];
  let n = 0;
  for (const group of byAngle.values()) {
    const sorted = group.slice().sort((a, b) => a.baseline - b.baseline || a.x - b.x);
    let run: Line[] = [];

    const flush = () => {
      if (run.length >= 2) blocks.push(makeBlock(run, n++));
      run = [];
    };

    for (const line of sorted) {
      if (!run.length) {
        run = [line];
        continue;
      }
      const prev = run[run.length - 1];
      const pitch = line.baseline - prev.baseline;
      const ref = Math.max(prev.fontHeight, line.fontHeight);
      const sizeRatio = ref / Math.max(0.01, Math.min(prev.fontHeight, line.fontHeight));
      const leftAligned = Math.abs(line.x - run[0].x) < ref * 0.75;
      const centreAligned = Math.abs(line.x + line.width / 2 - (run[0].x + run[0].width / 2)) < ref * 0.75;
      const pitchOk = pitch > ref * 0.6 && pitch < ref * 2.4;
      const pitchStable = run.length < 2 || Math.abs(pitch - (run[1].baseline - run[0].baseline)) < ref * 0.35;

      if (pitchOk && pitchStable && sizeRatio < 1.15 && (leftAligned || centreAligned)) {
        run.push(line);
      } else {
        flush();
        run = [line];
      }
    }
    flush();
  }
  return blocks;
}

function makeBlock(lines: Line[], n: number): TextBlock {
  const first = lines[0];
  const x = Math.min(...lines.map(l => l.x));
  const right = Math.max(...lines.map(l => l.x + l.width));
  const top = Math.min(...lines.map(l => l.top));
  const bottom = Math.max(...lines.map(l => l.top + l.height));
  const pitch = lines.length > 1 ? (lines[lines.length - 1].baseline - first.baseline) / (lines.length - 1) : first.fontHeight * 1.2;

  const centres = lines.map(l => l.x + l.width / 2);
  const centreSpread = Math.max(...centres) - Math.min(...centres);
  const leftSpread = Math.max(...lines.map(l => l.x)) - x;
  const align: TextBlock['align'] = centreSpread < leftSpread * 0.5 && leftSpread > first.fontHeight * 0.5 ? 'center' : 'left';

  const id = `${first.pageId}:b${n}`;
  for (const l of lines) l.blockId = id;

  return {
    id,
    pageId: first.pageId,
    lineIds: lines.map(l => l.id),
    x,
    top,
    width: right - x,
    height: bottom - top,
    pitch,
    fontHeight: first.fontHeight,
    font: first.font,
    align,
    angle: first.angle,
  };
}
