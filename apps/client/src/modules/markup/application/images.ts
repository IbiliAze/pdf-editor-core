////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument, type ImageAsset, type Page, type Point } from '../../document';
import { addElement, editor } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { ImageElement } from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { importDataUrl, importImage } from '../infrastructure/importImage';
////////////////////////////////////////////////////////////////////////////////////////??

/** How wide a picture is when it is put down, unless it is smaller. */
const WIDTHS: Record<ImageElement['kind'], number> = { image: 240, signature: 160 };

const placeImage = (asset: ImageAsset, page: Page, { x, y }: Point, kind: ImageElement['kind']): void => {
  const w = Math.min(WIDTHS[kind], asset.width);
  addElement({ id: nid(), type: 'image', pageId: page.id, x, y, w, h: (w * asset.height) / Math.max(1, asset.width), assetId: asset.id, kind });
};

const place = async (what: string, load: () => Promise<ImageAsset>, page: Page, at: Point, kind: ImageElement['kind']): Promise<void> => {
  try {
    const asset = await load();
    openDocument.get().addAsset(asset);
    placeImage(asset, page, at, kind);
  } catch (error) {
    editor.get().notify('error', `Could not add that ${what}: ${error instanceof Error ? error.message : String(error)}`);
  }
};

/** Asks for a file and puts it where the page was pressed. */
export const chooseImage = (page: Page, at: Point): void => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/gif,image/webp,image/bmp';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void place('image', () => importImage(file), page, at, 'image');
  };
  input.click();
};

/** Where the signature goes that is being drawn now. Nothing when none is. */
export const useSigning = create<{ spot: { page: Page; at: Point } | null }>()(() => ({ spot: null }));

export const placeSignature = async (dataUrl: string): Promise<void> => {
  const { spot } = useSigning.getState();
  useSigning.setState({ spot: null });
  if (spot) await place('signature', () => importDataUrl(dataUrl), spot.page, spot.at, 'signature');
};
