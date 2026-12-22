////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Locks the finished file with a password. pdf-lib cannot, so a fork of it that can is loaded, and only when somebody
 * has asked for a password: it is large, and most downloads never need it.
 */
export const encryptBytes = async (bytes: Uint8Array, { password }: ExportOptions): Promise<Uint8Array> => {
  if (!password?.userPassword) return bytes;
  const { PDFDocument } = await import('@cantoo/pdf-lib');
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  doc.encrypt({
    userPassword: password.userPassword,
    ownerPassword: password.ownerPassword || password.userPassword,
    permissions: { printing: 'highResolution' },
  });
  return doc.save();
};
