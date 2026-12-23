////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { resolve } from 'node:path';
import { createCanvas, GlobalFonts, loadImage, type Canvas } from '@napi-rs/canvas';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rgbToHex } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useSigning } from '../application/images';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { INKS } from '../domain/inks';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { loadSignatures, saveSignature } from '../infrastructure/signatureStorage';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import SignatureDialog from './SignatureDialog';
import SignatureModal from './SignatureModal';
////////////////////////////////////////////////////////////////////////////////////////??

const PAD = { width: 480, height: 160 };
const [BLACK, BLUE, RED] = INKS;
const FONTS = resolve(__dirname, '../../../../public/fonts');
GlobalFonts.registerFromPath(resolve(FONTS, 'greatvibes-regular.ttf'), 'Great Vibes');
GlobalFonts.registerFromPath(resolve(FONTS, 'playfair-regular.ttf'), 'Playfair Display');

/** The page's own canvases draw nothing in jsdom. Each gets one behind it that does, and is as large. */
const drawForReal = (): void => {
  const behind = new WeakMap<object, Canvas>();
  const realOf = (canvas: HTMLCanvasElement): Canvas => {
    const known = behind.get(canvas);
    if (known && known.width === canvas.width && known.height === canvas.height) return known;
    const real = createCanvas(canvas.width, canvas.height);
    const ctx = real.getContext('2d');
    const drawImage = ctx.drawImage.bind(ctx) as (picture: unknown, ...at: unknown[]) => void;
    Object.assign(ctx, { drawImage: (picture: object, ...at: unknown[]) => drawImage(behind.get(picture) ?? picture, ...at) });
    behind.set(canvas, real);
    return real;
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return realOf(this).getContext('2d') as never;
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
    return realOf(this).toDataURL('image/png');
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, take) {
    take(new Blob([realOf(this).toBuffer('image/png') as BlobPart], { type: 'image/png' }));
  });
};

/** What a picture in an address shows: its size, and the colours that are not see-through. */
const seen = async (dataUrl: string) => {
  const picture = await loadImage(Buffer.from(dataUrl.split(',')[1], 'base64'));
  const canvas = createCanvas(picture.width, picture.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(picture, 0, 0);
  const { data } = ctx.getImageData(0, 0, picture.width, picture.height);
  const colours = new Set<string>();
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255) colours.add(rgbToHex({ r: data[i], g: data[i + 1], b: data[i + 2] }));
  return { width: picture.width, height: picture.height, colours: [...colours] };
};

const onPick = vi.fn<(dataUrl: string) => void>();
const onClose = vi.fn();
const show = () => renderApp(<SignatureModal onPick={onPick} onClose={onClose} />);
const picked = () => onPick.mock.calls.at(-1)![0];
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => userEvent.click(button(name));
/** What was typed or taken from a photo becomes a picture first, which takes a moment. */
const place = () => act(async () => void fireEvent.click(button('Place signature')));
const choose = (name: string) => userEvent.click(screen.getByRole('tab', { name }));
const ink = (name: string) => userEvent.click(within(screen.getAllByRole('group', { name: 'Ink' })[0]).getByRole('button', { name }));
const pad = () => screen.getByLabelText<HTMLCanvasElement>('Draw your signature here');
const stroke = (...points: [number, number][]): void => {
  const [[x, y], ...rest] = points;
  fireEvent.pointerDown(pad(), { clientX: x, clientY: y });
  for (const [clientX, clientY] of rest) fireEvent.pointerMove(pad(), { clientX, clientY });
  fireEvent.pointerUp(pad());
};

beforeEach(() => {
  onPick.mockClear();
  onClose.mockClear();
  drawForReal();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(PAD.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(PAD.height);
});

describe('a signature that is drawn', () => {
  it('has a pad as large as it is shown from the first stroke on, sharp on a dense screen', async () => {
    vi.stubGlobal('devicePixelRatio', 2);
    renderApp(<SignatureModal onPick={onPick} onClose={onClose} />, { asInBrowser: true });
    await waitFor(() => expect(pad()).toBeInTheDocument());
    expect(pad()).toMatchObject({ width: PAD.width * 2, height: PAD.height * 2 });
  });

  it('is the ink alone, cut out of the pad', async () => {
    show();
    expect(button('Place signature')).toBeDisabled();
    stroke([100, 40], [150, 40], [200, 40]);
    await place();
    const { width, height, colours } = await seen(picked());
    // A hundred across and a pen's width, with a little room round it. The pad is far larger.
    expect(width).toBeGreaterThan(105);
    expect(width).toBeLessThan(125);
    expect(height).toBeLessThan(25);
    expect(colours).toEqual([BLACK.value]);
  });

  it('is as sharp as the screen it was drawn on', async () => {
    vi.stubGlobal('devicePixelRatio', 2);
    show();
    expect([pad().width, pad().height]).toEqual([PAD.width * 2, PAD.height * 2]);
    stroke([100, 40], [200, 40]);
    await place();
    expect((await seen(picked())).width).toBeGreaterThan(200);
  });

  it('may be a dot, takes the ink that is chosen last, and outlives a look at another way to sign', async () => {
    show();
    stroke([100, 40]);
    await ink(BLUE.name);
    expect(within(screen.getAllByRole('group', { name: 'Ink' })[0]).getByRole('button', { name: BLUE.name })).toHaveAttribute('aria-pressed', 'true');
    await choose('Type');
    await choose('Draw');
    await place();
    expect((await seen(picked())).colours).toEqual([BLUE.value]);
  });

  it('is started afresh with Clear, and a pointer that only passes over draws nothing', async () => {
    show();
    stroke([100, 40], [200, 40]);
    await press('Clear');
    expect(button('Clear')).toBeDisabled();
    fireEvent.pointerMove(pad(), { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(pad());
    expect(button('Place signature')).toBeDisabled();
    stroke([10, 10], [30, 10]);
    await place();
    // The first line is gone from it.
    expect((await seen(picked())).width).toBeLessThan(50);
  });
});

describe('a signature that is typed', () => {
  it('is written in the hand and the ink that were chosen', async () => {
    show();
    await choose('Type');
    const hands = within(screen.getByRole('group', { name: 'Hand' }));
    expect(hands.getByRole('button', { name: 'Great Vibes' })).toHaveTextContent('Your name');
    expect(hands.getByRole('button', { name: 'Great Vibes' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.type(screen.getByRole('textbox', { name: 'Your name' }), '  ');
    expect(button('Place signature')).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: 'Your name' }), 'Alex Morgan');
    await place();
    await waitFor(() => expect(onPick).toHaveBeenCalledOnce());
    const first = picked();
    await userEvent.click(hands.getByRole('button', { name: 'Playfair Display' }));
    await userEvent.click(within(screen.getAllByRole('group', { name: 'Ink' }).at(-1)!).getByRole('button', { name: RED.name }));
    expect(hands.getByRole('button', { name: 'Playfair Display' })).toHaveStyle({ color: RED.value });
    await place();
    await waitFor(() => expect(onPick).toHaveBeenCalledTimes(2));
    const [one, other] = [await seen(first), await seen(picked())];
    expect([one.colours, other.colours]).toEqual([[BLACK.value], [RED.value]]);
    expect(other.width).not.toBe(one.width);
  });
});

describe('a signature from a photo', () => {
  const photo = new File(['photo'], 'signature.jpg', { type: 'image/jpeg' });
  const upload = async () => {
    await choose('Upload');
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [photo] } });
  };

  it('loses the paper it was written on', async () => {
    const paper = createCanvas(200, 100);
    const ctx = paper.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 200, 100);
    ctx.fillStyle = '#000000';
    ctx.fillRect(50, 40, 100, 10);
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => Object.assign(paper, { close }));
    show();
    await upload();
    const shown = await screen.findByRole<HTMLImageElement>('img', { name: 'Your signature' });
    expect(close).toHaveBeenCalledOnce();
    await place();
    expect(picked()).toBe(shown.src);
    expect(await seen(picked())).toEqual({ width: 112, height: 22, colours: ['#000000'] });
  });

  it('says so when it cannot be read, and what to do, and lets go of the one before it', async () => {
    vi.stubGlobal('createImageBitmap', async () => createCanvas(20, 10));
    show();
    await upload();
    await screen.findByRole('img', { name: 'Your signature' });
    vi.stubGlobal('createImageBitmap', async () => {
      throw new DOMException('The source image could not be decoded.', 'InvalidStateError');
    });
    await upload();
    expect(await screen.findByText('That picture could not be read. Choose a PNG or JPEG.')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Your signature' })).not.toBeInTheDocument();
    expect(button('Place signature')).toBeDisabled();
    vi.stubGlobal('createImageBitmap', async () => createCanvas(20, 10));
    await upload();
    await screen.findByRole('img', { name: 'Your signature' });
    expect(screen.queryByText(/could not be read/)).not.toBeInTheDocument();
  });
});

describe('the signatures this browser keeps', () => {
  const kept = () => screen.queryByRole('region', { name: 'Saved in this browser' });

  it('has the one that was just placed, to be used again with one press', async () => {
    const { unmount } = show();
    expect(kept()).toBeNull();
    stroke([100, 40], [200, 40]);
    await place();
    const first = picked();
    expect(loadSignatures()).toEqual([first]);
    unmount();
    onPick.mockClear();
    show();
    await press('Use saved signature 1');
    expect(picked()).toBe(first);
  });

  it('forgets one when it is told to', async () => {
    saveSignature('data:image/png;base64,b2xk');
    saveSignature('data:image/png;base64,bmV3');
    show();
    await press('Forget saved signature 1');
    expect(loadSignatures()).toEqual(['data:image/png;base64,b2xk']);
    await press('Forget saved signature 1');
    expect(kept()).toBeNull();
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe('the dialog that asks for one', () => {
  const ask = () => {
    const [page] = blankPages(1);
    editorWith([], [page]);
    renderApp(<SignatureDialog />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    act(() => useSigning.setState({ spot: { page, at: { x: 30, y: 40 } } }));
  };

  it('puts it where the page was pressed', async () => {
    vi.stubGlobal('createImageBitmap', async (blob: Blob) => loadImage(Buffer.from(await blob.arrayBuffer())));
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:signature';
      },
    );
    ask();
    stroke([100, 40], [200, 40]);
    await place();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(elements()).toMatchObject([{ type: 'image', kind: 'signature', pageId: 'p1', x: 30, y: 40 }]));
  });

  it('leaves the page as it was when it is cancelled', async () => {
    ask();
    await press('Cancel');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(elements()).toEqual([]);
  });
});
