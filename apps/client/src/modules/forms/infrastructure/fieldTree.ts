////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFString, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////////??

/** Further up than any form is deep, so that one which is its own parent comes to an end. */
const DEPTH = 32;

/** It, the group it is in, and so on up. */
export const upFrom = (dict: PDFDict): PDFDict[] => {
  const all: PDFDict[] = [];
  for (let node: PDFObject | undefined = dict; node instanceof PDFDict && all.length < DEPTH; node = node.lookup(PDFName.of('Parent'))) all.push(node);
  return all;
};

const isText = (value: PDFObject | undefined): value is PDFString | PDFHexString => value instanceof PDFString || value instanceof PDFHexString;

export const isBox = (dict: PDFObject | undefined): dict is PDFDict => dict instanceof PDFDict && dict.lookup(PDFName.of('Subtype')) === PDFName.of('Widget');

/** What a field or its box says of itself, or what the group it is in says for it. */
export const saidFor = (dict: PDFDict, key: PDFName): PDFObject | undefined =>
  upFrom(dict)
    .map(one => one.lookup(key))
    .find(Boolean);

/** What the field is called that this is, or is a box of. Null for what is no part of a field: a comment has a name too, which is its author's. */
export const fieldNameOf = (dict: PDFDict): string | null => {
  if (!isBox(dict) && !saidFor(dict, PDFName.of('FT'))) return null;
  return upFrom(dict)
    .map(one => one.lookup(PDFName.of('T')))
    .filter(isText)
    .map(part => part.decodeText())
    .reverse()
    .join('.');
};

export const KIDS = PDFName.of('Kids');

export const listIn = (dict: PDFDict, key: PDFName): PDFArray | undefined => {
  const list = dict.lookup(key);
  return list instanceof PDFArray ? list : undefined;
};
