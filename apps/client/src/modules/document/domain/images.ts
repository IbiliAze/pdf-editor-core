/** A picture that was brought in. The elements that show it hold its id, and it is outside undo: it is large and never changes. */
export interface ImageAsset {
  id: string;
  bytes: ArrayBuffer;
  mime: 'image/png' | 'image/jpeg';
  /** an object URL, to show it on the page */
  url: string;
  width: number;
  height: number;
}
