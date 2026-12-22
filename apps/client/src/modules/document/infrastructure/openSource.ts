//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { createPages, sid, type Page, type SourceFile } from '../domain';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import type { PDFDocumentProxy } from './pdfjs';
import { pdfjsLib } from './pdfjs';
import { unlockRestricted } from './unlock';
////////////////////////////////////////////////////////////////////////////////////////??

/** An opened file, with what pdf.js reads and draws it by. */
export interface SourceDoc extends SourceFile {
  pdfjs: PDFDocumentProxy;
}

/** A file that needs a password, and was given none or another. */
export class PasswordRequiredError extends Error {
  constructor(readonly wrongPassword: boolean) {
    super(wrongPassword ? 'That password did not work.' : 'This PDF is password protected.');
    this.name = 'PasswordRequiredError';
  }
}

const passwordFault = (error: unknown): { code?: number } | null => {
  const fault = error as { name?: string; code?: number };
  return fault?.name === 'PasswordException' ? fault : null;
};

/** A file's name without `.pdf`, and without a path in front of it. */
export const baseName = (name: string): string => name.replace(/^.*[\\/]/, '').replace(/\.pdf$/i, '');

/** pdf-lib cannot read an encrypted file, so the bytes that are kept for the export are decrypted as the file is opened. */
const decrypted = async (bytes: ArrayBuffer, password: string): Promise<ArrayBuffer> => {
  try {
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const saved = await (await PDFDocument.load(bytes, { password })).save();
    return saved.slice().buffer as ArrayBuffer;
  } catch {
    throw new PasswordRequiredError(true);
  }
};

export const openSource = async (file: File, password?: string): Promise<{ source: SourceDoc; pages: Page[] }> => {
  const original = await file.arrayBuffer();
  const opened = password ? await decrypted(original, password) : await unlockRestricted(original);
  const bytes = opened ?? original;

  let doc: PDFDocumentProxy;
  try {
    // pdf.js hands its buffer to the worker, so it is given a copy. It keeps the bytes of the fonts only when asked.
    doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes.slice(0)), fontExtraProperties: true }).promise;
  } catch (error) {
    const fault = passwordFault(error);
    if (fault) throw new PasswordRequiredError(fault.code === 2);
    throw error;
  }

  const sizes = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const { width, height } = page.getViewport({ scale: 1 });
    sizes.push({ width, height, rotate: page.rotate });
  }

  const source: SourceDoc = {
    id: sid('src'),
    name: baseName(file.name),
    bytes,
    pdfjs: doc,
    pageCount: doc.numPages,
    encrypted: Boolean(opened),
    xfaOnly: Boolean(doc.isPureXfa),
  };
  return { source, pages: createPages(source.id, sizes) };
};
