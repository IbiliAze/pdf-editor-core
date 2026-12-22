////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { clampInt, rgbToHex, type Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

export interface SampledColors {
  bg: string;
  color: string;
}

/**
 * Sample the rendered canvas around a rect to recover its background and text
 * colors, so the cover rectangle and replacement text blend in even on
 * non-white pages. `scale` is device pixels per scale-1 display unit.
 */
export function sampleRectColors(canvas: HTMLCanvasElement, rect: Rect, scale: number): SampledColors {
  const fallback: SampledColors = { bg: '#ffffff', color: '#111827' };
  try {
    if (!canvas || !canvas.width || !scale) return fallback;
    const pad = Math.max(2, Math.round(2 * scale));
    const x0 = clampInt(Math.floor(rect.x * scale) - pad, 0, canvas.width - 1);
    const y0 = clampInt(Math.floor(rect.y * scale) - pad, 0, canvas.height - 1);
    const x1 = clampInt(Math.ceil((rect.x + rect.w) * scale) + pad, 0, canvas.width);
    const y1 = clampInt(Math.ceil((rect.y + rect.h) * scale) + pad, 0, canvas.height);
    const w = x1 - x0;
    const h = y1 - y0;
    if (w < 3 || h < 3) return fallback;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;
    const data = ctx.getImageData(x0, y0, w, h).data;

    // Background: the dominant color along the border of the padded box.
    const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
    const addBorder = (px: number, py: number) => {
      const i = (py * w + px) * 4;
      const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      e.n++;
      e.r += data[i];
      e.g += data[i + 1];
      e.b += data[i + 2];
      buckets.set(key, e);
    };
    for (let px = 0; px < w; px++) {
      addBorder(px, 0);
      addBorder(px, h - 1);
    }
    for (let py = 0; py < h; py++) {
      addBorder(0, py);
      addBorder(w - 1, py);
    }
    let bg = { r: 255, g: 255, b: 255 };
    let best = 0;
    for (const e of buckets.values()) {
      if (e.n > best) {
        best = e.n;
        bg = { r: e.r / e.n, g: e.g / e.n, b: e.b / e.n };
      }
    }
    const bgHex = rgbToHex(bg);

    // Text color: average of the pixels farthest from the background.
    const step = Math.max(1, Math.round(Math.sqrt((w * h) / 40000)));
    let maxD = 0;
    const samples: [number, number][] = [];
    for (let yy = 0; yy < h; yy += step) {
      for (let xx = 0; xx < w; xx += step) {
        const i = (yy * w + xx) * 4;
        const d = (data[i] - bg.r) ** 2 + (data[i + 1] - bg.g) ** 2 + (data[i + 2] - bg.b) ** 2;
        if (d > maxD) maxD = d;
        samples.push([d, i]);
      }
    }
    if (maxD < 3200) return { bg: bgHex, color: '#111827' };
    const thr = maxD * 0.6;
    let cn = 0;
    let cr = 0;
    let cg = 0;
    let cb = 0;
    for (const [d, i] of samples) {
      if (d >= thr) {
        cn++;
        cr += data[i];
        cg += data[i + 1];
        cb += data[i + 2];
      }
    }
    if (!cn) return { bg: bgHex, color: '#111827' };
    return { bg: bgHex, color: rgbToHex({ r: cr / cn, g: cg / cn, b: cb / cn }) };
  } catch {
    return fallback;
  }
}
