/** Ink that hangs together: most letters are one, an i is two, and two that touch are one. */
export interface Shape {
  left: number;
  right: number;
  /** How many points it is made of. */
  ink: number;
}

interface Run {
  from: number;
  to: number;
  shape: number;
}

/** Everything that hangs together in a part of a picture, also over a corner. */
export const shapesIn = (
  { left, right, top, bottom }: { left: number; right: number; top: number; bottom: number },
  isInk: (x: number, y: number) => boolean,
): Shape[] => {
  const shapes: Shape[] = [];
  /** Two shapes that turn out to be one point to the first of them. */
  const partOf: number[] = [];
  const whole = (shape: number): number => {
    let at = shape;
    while (partOf[at] !== at) at = partOf[at];
    partOf[shape] = at;
    return at;
  };
  const join = (a: number, b: number): number => {
    const [first, second] = [whole(a), whole(b)].sort((x, y) => x - y);
    if (first === second) return first;
    partOf[second] = first;
    const [into, from] = [shapes[first], shapes[second]];
    into.left = Math.min(into.left, from.left);
    into.right = Math.max(into.right, from.right);
    into.ink += from.ink;
    return first;
  };

  let above: Run[] = [];
  for (let y = top; y < bottom; y += 1) {
    const runs: Run[] = [];
    let next = 0;
    for (let x = left; x < right; x += 1) {
      if (!isInk(x, y)) continue;
      const from = x;
      while (x < right && isInk(x, y)) x += 1;
      let shape = -1;
      while (next < above.length && above[next].to < from) next += 1;
      for (let i = next; i < above.length && above[i].from <= x; i += 1) shape = shape < 0 ? whole(above[i].shape) : join(shape, above[i].shape);
      if (shape < 0) {
        shape = shapes.push({ left: from, right: x, ink: 0 }) - 1;
        partOf.push(shape);
      }
      const own = shapes[shape];
      own.left = Math.min(own.left, from);
      own.right = Math.max(own.right, x);
      own.ink += x - from;
      runs.push({ from, to: x, shape });
    }
    above = runs;
  }
  return shapes.filter((_, i) => partOf[i] === i);
};
