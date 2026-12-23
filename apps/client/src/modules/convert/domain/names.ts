/** What no system takes in the name of a file, or takes for a folder. */
const REFUSED = /[\\/:*?"<>|\p{Cc}]+/gu;

/** The files of an archive: `letter 03.png`. Numbers of one length, so that they are listed in their order. */
export const numbered = (name: string, number: number, highest: number, extension: string): string =>
  `${name.replace(REFUSED, '-').trim() || 'document'} ${String(number).padStart(String(highest).length, '0')}.${extension}`;
