////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { framePoint, intoFrame, rotatePointForPage } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Picture, Quarter } from './picture';
import type { Hold } from './recognised';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page as it was drawn, held so that its lines are level, with what brings a point of the picture back to the page. */
export interface Drawn extends Hold {
  picture: Picture;
  /** The page, in its own points, as it was turned. */
  width: number;
  height: number;
  /** Points of the page to one of the picture. */
  scale: number;
  /** Where the picture's corner lies in the page's own frame, which leans as its lines do. */
  left: number;
  top: number;
}

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where a box of a picture lies once the picture is turned back. */
export const levelBox = ({ left, top, right, bottom }: Edges, { width, height }: Pick<Picture, 'width' | 'height'>, by: Quarter): Edges => {
  const [a, b] = [rotatePointForPage({ x: left, y: top }, -by, width, height), rotatePointForPage({ x: right, y: bottom }, -by, width, height)];
  return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) };
};

/** A picture turned back, which is anticlockwise. */
export const pictureTurnedBack = (picture: Picture, by: Quarter): Picture => {
  if (!by) return picture;
  const { width, height, grey } = picture;
  const [w, h] = by === 180 ? [width, height] : [height, width];
  const turned = new Uint8Array(grey.length);
  // Where the first point of the new picture is in the old one, and how far it is from there to the next, across and down.
  const [first, across, down] = { 90: [width - 1, width, -1], 180: [grey.length - 1, -1, -width], 270: [(height - 1) * width, -width, 1] }[by];
  for (let y = 0, to = 0; y < h; y += 1) for (let x = 0, from = first + y * down; x < w; x += 1, from += across, to += 1) turned[to] = grey[from];
  return { width: w, height: h, grey: turned };
};

/** The same drawing with the page turned back, for lines that lie on their side in it, or on their head. */
export const turnedBack = (drawn: Drawn, by: Quarter): Drawn => {
  if (!by) return drawn;
  const { picture, turn, lean, width, height, scale, left, top } = drawn;
  // The corner of the new picture, found in the old one and taken along with the page.
  const corner = rotatePointForPage(
    { x: 0, y: 0 },
    by,
    ...(by === 180 ? ([picture.width, picture.height] as const) : ([picture.height, picture.width] as const)),
  );
  const onPage = framePoint({ angle: lean }, corner.x * scale + left, corner.y * scale + top);
  const { u, v } = intoFrame(lean, rotatePointForPage(onPage, -by, width, height));
  return {
    picture: pictureTurnedBack(picture, by),
    turn: (turn - by + 360) % 360,
    lean,
    ...(by === 180 ? { width, height } : { width: height, height: width }),
    scale,
    left: u,
    top: v,
  };
};
