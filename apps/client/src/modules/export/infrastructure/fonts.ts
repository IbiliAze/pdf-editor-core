////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { StandardFontEmbedder, type PDFDocument, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { familiesLike, fontFileFor, standardFontFor, type FontSpec } from '../../document';
import type { OriginalFont } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

// The 14 standard fonts only cover WinAnsi. Map lookalikes onto encodable
// characters.
const REPLACEMENTS: Record<string, string> = {
  '\t': ' ',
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

/** What each font can draw. Asked once: a font of its own goes through all its letters for the answer. */
const known = new WeakMap<PDFFont, ReadonlySet<number>>();
const lettersOf = (font: PDFFont): ReadonlySet<number> => {
  const letters = known.get(font) ?? new Set(font.getCharacterSet());
  known.set(font, letters);
  return letters;
};

const canWrite = (letters: ReadonlySet<number>, character: string): boolean =>
  [...(REPLACEMENTS[character] ?? character)].every(letter => letter === '\n' || letters.has(letter.codePointAt(0)!));

/** The text as a font can write it. What it has no glyph for is left out, because it would be an empty box. */
export const sanitizeForFont = (text: string, font: PDFFont): string =>
  [...text]
    .filter(character => canWrite(lettersOf(font), character))
    .map(character => REPLACEMENTS[character] ?? character)
    .join('');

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

/** The next try may well have it, so a file is not written without the words that are set in it. */
export class FontNotLoaded extends Error {
  constructor(cause: unknown) {
    super('A font could not be loaded. Check your connection, then download again.', { cause });
  }
}

const fetchFont = async (file: string): Promise<ArrayBuffer> => {
  try {
    const answer = await fetch(file);
    if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
    return await answer.arrayBuffer();
  } catch (error) {
    throw new FontNotLoaded(error);
  }
};

/** What is read, and not only a sign for how to read it. Of these alone somebody has to be told. */
const isSeen = (character: string): boolean => !/[\s\p{C}\p{M}]/u.test(character);

type EmbedFont = (spec: FontSpec, sample?: string, original?: OriginalFont) => Promise<PDFFont>;

/** A font that the editor brings, before it is known whether it is needed. */
interface Face {
  letters: ReadonlySet<number>;
  embed: () => Promise<PDFFont>;
}

/**
 * Puts fonts into one file, each of them once. Where the chosen family lacks a letter, the one like it that lacks the fewest
 * is taken, and `onMissing` hears which letters will not be in the file even so.
 */
export const createFontResolver = (out: PDFDocument, onMissing: (characters: string[]) => void = () => undefined): EmbedFont => {
  const faces = new Map<string, Promise<Face>>();
  const embedded = new Map<string, Promise<PDFFont>>();
  const bytesOf = new Map<string, Promise<Uint8Array | null>>();

  const once = <T>(cache: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> => {
    const made = cache.get(key) ?? make();
    cache.set(key, made);
    return made;
  };

  const faceOf = (spec: FontSpec): Promise<Face> => {
    const key = `${spec.family}-${spec.bold}-${spec.italic}`;
    return once(faces, key, async () => {
      const file = fontFileFor(spec);
      if (!file) {
        const name = standardFontFor(spec);
        const letters = new Set(StandardFontEmbedder.for(name as Parameters<typeof StandardFontEmbedder.for>[0]).encoding.supportedCodePoints);
        return { letters, embed: () => once(embedded, key, () => out.embedFont(name)) };
      }
      const bytes = await fetchFont(file);
      const letters = new Set(fontkit.create(new Uint8Array(bytes)).characterSet);
      return { letters, embed: () => once(embedded, key, () => out.embedFont(bytes, { subset: true })) };
    });
  };

  const family = async (spec: FontSpec, sample = ''): Promise<PDFFont> => {
    const seen = [...new Set(sample)].filter(isSeen);
    const tried = async (family: FontSpec['family']) => {
      const face = await faceOf({ ...spec, family });
      return { face, missing: seen.filter(character => !canWrite(face.letters, character)) };
    };
    let best = await tried(spec.family);
    for (const like of familiesLike(spec.family)) {
      if (!best.missing.length) break;
      const other = await tried(like);
      if (other.missing.length < best.missing.length) best = other;
    }
    if (best.missing.length) onMissing(best.missing);
    return best.face.embed();
  };

  return async (spec, sample, original) => {
    if (sample && original) {
      try {
        const bytes = await once(bytesOf, original.key, original.load);
        // Asked for every text: that the last one could be drawn says nothing about this one.
        if (bytes && fontUsable(bytes, sample)) return await once(embedded, original.key, () => out.embedFont(bytes, { subset: true }));
      } catch {
        // A font that cannot be used again is what the family below is for.
      }
    }
    return family(spec, sample);
  };
};

const NAMED = 5;

/** What to say of letters that are not in the file. */
export const aboutMissing = (characters: readonly string[]): string => {
  const named = characters.slice(0, NAMED).map(character => `“${character}”`);
  const more = characters.length - named.length;
  const last = more ? `${more} more` : named.length > 1 ? named.pop() : undefined;
  return `${[named.join(', '), last].filter(Boolean).join(' and ')} could not be written, because the font does not have ${characters.length > 1 ? 'them' : 'it'}.`;
};
