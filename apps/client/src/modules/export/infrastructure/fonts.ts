////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { PDFDocument, PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { fontFileFor, standardFontFor, type FontSpec } from '../../document';
import type { OriginalFont } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

// The 14 standard fonts only cover WinAnsi. Map lookalikes onto encodable
// characters and drop anything the font still cannot encode.
const REPLACEMENTS: Record<string, string> = {
  '­': '-', // soft hyphen
  '‐': '-', // hyphen
  '‑': '-', // non-breaking hyphen
  '‒': '-', // figure dash
  '–': '-', // en dash
  '—': '-', // em dash
  '−': '-', // minus sign
  ʼ: "'", // modifier apostrophe
  '′': "'", // prime
  '″': '"', // double prime
  ﬀ: 'ff',
  ﬁ: 'fi',
  ﬂ: 'fl',
  ﬃ: 'ffi',
  ﬄ: 'ffl',
  ' ': ' ', // non-breaking space
  ' ': ' ', // figure space
  ' ': ' ', // narrow no-break space
  ' ': '\n', // line separator
  ' ': '\n', // paragraph separator
};

export function sanitizeForFont(text: string, font: PDFFont): string {
  let out = '';
  for (const ch of String(text)) {
    const mapped = REPLACEMENTS[ch] ?? ch;
    if (mapped === '\n') {
      out += '\n';
      continue;
    }
    try {
      font.widthOfTextAtSize(mapped, 10);
      out += mapped;
    } catch {
      // not encodable in this font; drop it
    }
  }
  return out;
}

/**
 * True when the original embedded font can safely render `sample`.
 *
 * Subset fonts only carry the glyphs the document used, and fonts pdf.js
 * rebuilt from a CID font can have a synthetic cmap, so coverage is checked
 * character by character. Spaces are checked like any other character: a PDF
 * often positions words with text-space offsets instead of a space glyph, and
 * a font without one draws .notdef boxes between every word.
 */
export function fontUsable(bytes: Uint8Array, sample: string): boolean {
  if (!bytes?.length) return false;
  try {
    const font = fontkit.create(bytes);
    if (!font || !font.numGlyphs) return false;
    for (const ch of sample) {
      const cp = ch.codePointAt(0);
      if (cp == null) continue;
      // newlines are drawn as line breaks, never as glyphs
      if (cp === 10 || cp === 13) continue;
      if (!font.hasGlyphForCodePoint(cp)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

const fetchFont = async (file: string): Promise<ArrayBuffer> => {
  const res = await fetch(file);
  if (!res.ok) throw new Error(`Could not load font ${file}`);
  return res.arrayBuffer();
};

/** Puts fonts into one file, each of them once. */
export const createFontResolver = (out: PDFDocument): ((spec: FontSpec, sample?: string, original?: OriginalFont) => Promise<PDFFont>) => {
  const families = new Map<string, Promise<PDFFont>>();
  const bytesOf = new Map<string, Promise<Uint8Array | null>>();
  const originals = new Map<string, Promise<PDFFont>>();

  const once = <T>(cache: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> => {
    const made = cache.get(key) ?? make();
    cache.set(key, made);
    return made;
  };

  const family = (spec: FontSpec): Promise<PDFFont> =>
    once(families, `${spec.family}-${spec.bold}-${spec.italic}`, async () => {
      const file = fontFileFor(spec);
      return file ? out.embedFont(await fetchFont(file), { subset: true }) : out.embedFont(standardFontFor(spec));
    });

  return async (spec, sample, original) => {
    if (sample && original) {
      try {
        const bytes = await once(bytesOf, original.key, original.load);
        // Asked for every text: that the last one could be drawn says nothing about this one.
        if (bytes && fontUsable(bytes, sample)) return await once(originals, original.key, () => out.embedFont(bytes, { subset: true }));
      } catch {
        // A font that cannot be used again is what the family below is for.
      }
    }
    return family(spec);
  };
};
