//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { dateInWords } from './dates';
import { aboutHidden, hiddenInAll, isSameWritten, NOTHING_HIDDEN, NOTHING_WRITTEN, writtenWith } from './details';
////////////////////////////////////////////////////////////////////////////////////////??

describe('what the file will say', () => {
  const original = { ...NOTHING_WRITTEN, title: 'Report', author: 'A. Example' };

  it('is what it says already, but for what was typed, which may be nothing', () => {
    expect(writtenWith(original)).toEqual(original);
    expect(writtenWith(original, { author: '', keywords: 'harbour' })).toEqual({ title: 'Report', author: '', subject: '', keywords: 'harbour' });
  });

  it('is the same when each part of it is', () => {
    expect(isSameWritten(original, { ...original })).toBe(true);
    expect(isSameWritten(original, { ...original, subject: 'Cranes' })).toBe(false);
  });
});

describe('what is hidden in a file, in words', () => {
  it('is nothing when there is nothing', () => {
    expect(aboutHidden(NOTHING_HIDDEN)).toEqual([]);
  });

  it('is a line for each kind', () => {
    const all = {
      hasXmp: true,
      pictures: 1,
      attachments: ['a.txt'],
      scripts: 2,
      hasThumbnails: true,
      layers: ['One', 'Two'],
      hasPrivateNotes: true,
      commenters: ['A. Example'],
    };
    expect(aboutHidden(all)).toEqual([
      'A second copy of its details, for other programs (XMP)',
      'One attached file: a.txt',
      '2 scripts',
      'One picture with details of its own, such as the camera, the date or the place',
      'Who wrote the comments: A. Example',
      'Small pictures of its pages',
      'Notes that the program which made it left for itself',
      '2 layers: One, Two',
    ]);
  });

  it('names a few of many', () => {
    expect(aboutHidden({ ...NOTHING_HIDDEN, attachments: ['1', '2', '3', '4', '5', '6', '7'], pictures: 3 })).toEqual([
      '7 attached files: 1, 2, 3, 4, 5 and 2 more',
      '3 pictures with details of their own, such as the camera, the date or the place',
    ]);
  });

  it('is that of all the files a document is made of', () => {
    const one = { ...NOTHING_HIDDEN, pictures: 2, scripts: 1, attachments: ['a.txt'], commenters: ['A. Example'] };
    expect(hiddenInAll([one, { ...one, hasXmp: true, layers: ['One'] }])).toEqual({
      ...NOTHING_HIDDEN,
      hasXmp: true,
      pictures: 4,
      scripts: 2,
      attachments: ['a.txt', 'a.txt'],
      commenters: ['A. Example'],
      layers: ['One'],
    });
  });
});

it.each([
  ["D:20240503140200+01'00'", '3 May 2024 at 14:02'],
  ['D:20240503', '3 May 2024'],
  ['2024', '1 January 2024'],
  ['last spring', 'last spring'],
])('tells the date %s as %s', (written, words) => {
  expect(dateInWords(written)).toBe(words);
});
