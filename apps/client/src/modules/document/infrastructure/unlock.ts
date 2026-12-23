////////////////////////////////////////////////////////////////////////////////////?INFRA
import { loadLocks } from './locks';
////////////////////////////////////////////////////////////////////////////////////////??

/** A copy of a locked file that is not locked. */
export const unlocked = async (bytes: ArrayBuffer, password: string): Promise<ArrayBuffer> => {
  const { PDFDocument } = await loadLocks();
  const doc = await PDFDocument.load(bytes, { password, updateMetadata: false });
  // While it unlocks a file, the library forgets where the title and the author are. The locked file tells it in clear.
  const { trailerInfo } = (await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })).context;
  doc.context.trailerInfo.Info ??= trailerInfo.Info;
  const saved = await doc.save();
  return saved.slice().buffer as ArrayBuffer;
};

/**
 * Many PDFs open without a password yet are encrypted, to restrict printing or
 * copying. pdf.js reads them, but pdf-lib cannot decrypt, so anything it wrote
 * from their bytes would come out garbled.
 *
 * Returns a decrypted copy of such a file, or null when there is nothing to do:
 * it is not encrypted, or it needs a password the visitor has to type.
 */
export async function unlockRestricted(bytes: ArrayBuffer): Promise<ArrayBuffer | null> {
  // The trailer names the entry in clear text; without it there is no need to
  // load the large library that can decrypt.
  if (!new TextDecoder('latin1').decode(bytes).includes('/Encrypt')) return null;
  // Outside of the attempt: a file that is taken for an unlocked one comes out garbled.
  const { PDFDocument } = await loadLocks();
  try {
    const probe = await PDFDocument.load(bytes, { ignoreEncryption: true });
    if (!probe.isEncrypted) return null;
    return await unlocked(bytes, '');
  } catch {
    return null;
  }
}
