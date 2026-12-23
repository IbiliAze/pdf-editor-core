/** What somebody made of the document's details here. One that is not given is as it came. */
export interface Details {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  /** The downloaded file says nothing of itself, of whoever made it, or of when. What is typed stays here, and is not in it. */
  clean?: boolean;
}

declare module '../../document/domain/parts' {
  interface DocumentParts {
    details?: Details;
  }
}

export const FIELDS = ['title', 'author', 'subject', 'keywords'] as const;
export type Field = (typeof FIELDS)[number];
export type Written = Readonly<Record<Field, string>>;

export const NOTHING_WRITTEN: Written = { title: '', author: '', subject: '', keywords: '' };

/** What the file will say, when it says `original` by itself. */
export const writtenWith = (original: Written, details: Details = {}): Written => ({
  title: details.title ?? original.title,
  author: details.author ?? original.author,
  subject: details.subject ?? original.subject,
  keywords: details.keywords ?? original.keywords,
});

export const isSameWritten = (a: Written, b: Written): boolean => FIELDS.every(field => a[field] === b[field]);

/** What is in a file and is not seen on its pages. */
export interface Hidden {
  /** A second copy of the details, for other programs, which often holds more than the first. */
  hasXmp: boolean;
  /** How many of its pictures say when, where or with what they were taken. */
  pictures: number;
  attachments: readonly string[];
  scripts: number;
  hasThumbnails: boolean;
  layers: readonly string[];
  /** What the program that made it left for itself. */
  hasPrivateNotes: boolean;
  /** Who wrote the comments. */
  commenters: readonly string[];
}

export const NOTHING_HIDDEN: Hidden = {
  hasXmp: false,
  pictures: 0,
  attachments: [],
  scripts: 0,
  hasThumbnails: false,
  layers: [],
  hasPrivateNotes: false,
  commenters: [],
};

const together = (lists: readonly (readonly string[])[]): string[] => [...new Set(lists.flat())];

/** That of several files. */
export const hiddenInAll = (all: readonly Hidden[]): Hidden => ({
  hasXmp: all.some(({ hasXmp }) => hasXmp),
  pictures: all.reduce((sum, { pictures }) => sum + pictures, 0),
  attachments: all.flatMap(({ attachments }) => attachments),
  scripts: all.reduce((sum, { scripts }) => sum + scripts, 0),
  hasThumbnails: all.some(({ hasThumbnails }) => hasThumbnails),
  layers: together(all.map(({ layers }) => layers)),
  hasPrivateNotes: all.some(({ hasPrivateNotes }) => hasPrivateNotes),
  commenters: together(all.map(({ commenters }) => commenters)),
});

const counted = (n: number, one: string, many: string): string => (n === 1 ? `One ${one}` : `${n} ${many}`);
/** More names than this are more than anybody reads. */
const MOST_NAMES = 5;
const listed = (names: readonly string[]): string => {
  const more = names.length - MOST_NAMES;
  return more > 0 ? `${names.slice(0, MOST_NAMES).join(', ')} and ${more} more` : names.join(', ');
};

/** The same in plain words, a line for each. */
export const aboutHidden = ({ hasXmp, pictures, attachments, scripts, hasThumbnails, layers, hasPrivateNotes, commenters }: Hidden): string[] => [
  ...(hasXmp ? ['A second copy of its details, for other programs (XMP)'] : []),
  ...(attachments.length ? [`${counted(attachments.length, 'attached file', 'attached files')}: ${listed(attachments)}`] : []),
  ...(scripts ? [counted(scripts, 'script', 'scripts')] : []),
  ...(pictures
    ? [`${counted(pictures, 'picture', 'pictures')} with details of ${pictures === 1 ? 'its' : 'their'} own, such as the camera, the date or the place`]
    : []),
  ...(commenters.length ? [`Who wrote the comments: ${listed(commenters)}`] : []),
  ...(hasThumbnails ? ['Small pictures of its pages'] : []),
  ...(hasPrivateNotes ? ['Notes that the program which made it left for itself'] : []),
  ...(layers.length ? [`${counted(layers.length, 'layer', 'layers')}: ${listed(layers)}`] : []),
];
