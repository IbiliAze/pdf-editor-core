////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { loadLocks } from '../../document';
import type { ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** Locks the finished file with a password, when somebody has asked for one. */
export const encryptBytes = async (bytes: Uint8Array, { password }: ExportOptions): Promise<Uint8Array> => {
  if (!password?.userPassword) return bytes;
  const { PDFDocument } = await loadLocks();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  doc.encrypt({
    userPassword: password.userPassword,
    ownerPassword: password.ownerPassword || password.userPassword,
    permissions: { printing: 'highResolution' },
  });
  return doc.save();
};
