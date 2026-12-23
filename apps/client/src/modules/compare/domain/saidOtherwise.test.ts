////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { describe, expect, it } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { finish, paragraph, redactedSheet, sheet, toldOf, type Line } from '../../../test/comparing';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { saidAgain } from './hidden';
////////////////////////////////////////////////////////////////////////////////////////??

const HOUSE = 'The tenant keeps the garden in order, cuts the hedge twice a year, and leaves the old apple tree where it stands.';
const ROOF = 'Repairs to the roof and to the outer walls are for the landlord to make, once the tenant has told him of what is wrong.';

const both = (now: Parameters<typeof toldOf>[0], before: Parameters<typeof toldOf>[1]) =>
  (['a', 'b'] as const).map(later => toldOf(now, before, later).join('\n'));

/** What is said of two documents of two pages, of which the first has `secret` redacted, and the second page of the other says `again` in a new sentence. */
const toldAgain = (secret: string, again: readonly Line[] | string): string[] => {
  const first = paragraph(`It was agreed with ${secret} on Monday that the rent is paid in advance.`, { letters: 90 });
  const last = typeof again === 'string' ? [[`It has to do with ${again} in the end.`, 50, 300] as const] : again;
  const a = [
    redactedSheet(first, new RegExp(secret.replaceAll(/[.+*?^${}()|[\]\\]/g, '\\$&'), 'g')),
    sheet([...paragraph(HOUSE), ...paragraph(ROOF, { y: 200 })]),
  ];
  return both(a, [sheet(first), sheet([...paragraph(HOUSE), ...paragraph(ROOF, { y: 200 }), ...last])]);
};

describe('what is redacted, and is written another way elsewhere in the other file', () => {
  it.each([
    ['98,417', '98,417.00'],
    ['98,417.00', '98,417'],
    ['98,417', 'GBP98,417'],
    ['50', '50.00'],
    ['1980', '12/03/1980'],
    ['12/03/1980', '1980'],
    ['12.03.1980', '12/03/1980'],
    ['GB29 NWBK 6016 1331 9268 19', 'GB29NWBK60161331926819'],
    ['GB29NWBK60161331926819', 'GB29 NWBK 6016 1331 9268 19'],
    ['4111 1111 1111 1234', '4111-1111-1111-1234'],
    ['020 7946 0000', '02079460000'],
    ['0207 9460 000', '020 7946 0000'],
    ['Smiths', 'Smith'],
    ['Smith', 'Smiths'],
    ['Nowaka', 'Nowak'],
    ['Groß', 'GROSS'],
    ['GROSS', 'Groß'],
    ['Marker', 'Marker’s'],
    ['98.5', '98.50'],
    ['98.50', '98.5'],
    ['1,250', '1 250'],
    ['98,417', '98 417,00'],
    ['98 417', '98,417.00'],
  ])('is not quoted: %s as %s', (secret, again) => {
    for (const said of toldAgain(secret, again)) {
      // When it is most of the sentence, all of that is hidden.
      expect(said).toMatch(/“(It has to do with )?\[redacted\][^”]*” was/);
      expect(said).not.toContain(again);
    }
  });

  it.each([
    ['98,417', '12,417'],
    ['1980', '2024'],
    ['Marker', 'Bishop'],
    ['020 7946 0000', '020 8111 2222'],
  ])('is no reason to hide what is something else: %s and %s', (secret, again) => {
    for (const said of toldAgain(secret, again)) expect(said).toContain(again.split(' ').at(-1));
  });

  it.each([
    ['750', 'Bill 12/750 is paid.', 'The bonus of 750 is due in May.', '750'],
    ['1,250', 'It comes to 1,250.50 with the tax.', 'The bonus of 1,250 is due in May.', '1,250'],
    ['1980', 'It began on 12/03/1980 in the town.', 'He was born in 1980 on the coast.', '1980'],
    ['985', 'The fee is 98.50 with the tax.', 'The bonus of 985 is due in May.', '985'],
    ['15', 'The fee is 1.50 with the tax.', 'The bonus of 15 is due in May.', '15'],
    ['1,250', 'It comes to 1 250,50 with the tax.', 'The bonus of 1,250 is due in May.', '1,250'],
  ])('is not quoted because a longer number that can be read has it in it: %s in “%s”', (secret, seen, again, said) => {
    const first = paragraph(`It was agreed with ${secret} on Monday that the rent is paid in advance.`, { letters: 90 });
    const second = [...paragraph(HOUSE), ...paragraph(ROOF, { y: 200 }), [seen, 50, 260] as const];
    const a = [redactedSheet(first, new RegExp(secret, 'g')), sheet(second)];
    for (const told of both(a, [sheet(first), sheet([...second, [again, 50, 300]])])) {
      expect(told).toContain('[redacted]');
      expect(told).not.toContain(said);
    }
  });

  it.each([
    ['3,250', '3', '250'],
    ['13,250', '13', '250'],
    ['3 250', '3', '250'],
  ])('is not quoted because two cells beside each other have its figures: %s', (secret, count, price) => {
    const first = paragraph(`It was agreed with ${secret} on Monday that the rent is paid in advance.`, { letters: 90 });
    const second: Line[] = [...paragraph(HOUSE), ...paragraph(ROOF, { y: 200 }), [count, 50, 260], [price, 150, 260]];
    const a = [redactedSheet(first, new RegExp(secret, 'g')), sheet(second)];
    for (const told of both(a, [sheet(first), sheet([...second, [`The bonus of ${secret} is due in May.`, 50, 300]])])) {
      expect(told).toContain('[redacted]');
      expect(told).not.toContain(secret);
    }
  });

  it('is not quoted because two single figures that can be read would make it up', () => {
    const first = paragraph('It was agreed with 15 on Monday that the rent is paid in advance.', { letters: 90 });
    const second: Line[] = [...paragraph(HOUSE), ...paragraph(ROOF, { y: 200 }), ['The keys 1 5 and 9 are lost.', 50, 260]];
    const a = [redactedSheet(first, /15/g), sheet(second)];
    for (const told of both(a, [sheet(first), sheet([...second, ['The bonus of 15 is due in May.', 50, 300]])])) {
      expect(told).toContain('[redacted]');
      expect(told).not.toContain('15');
    }
  });

  it.each([
    ['1,250', '1,250.00', '1,250'],
    ['1,250', '1 250', '1,250'],
    ['1,250.50', '1 250,50', '1,250.50'],
    ['98.50', '98.5', '98.50'],
  ])('may be quoted when the open document shows the same sum: %s and %s', (secret, seen, again) => {
    const first = paragraph(`It was agreed with ${secret} on Monday that the rent is paid in advance.`, { letters: 90 });
    const second = [...paragraph(HOUSE), ...paragraph(ROOF, { y: 200 }), [`It comes to ${seen} with the tax.`, 50, 260] as const];
    const a = [redactedSheet(first, new RegExp(secret, 'g')), sheet(second)];
    for (const told of both(a, [sheet(first), sheet([...second, [`The bonus of ${again} is due in May.`, 50, 300]])])) expect(told).toContain(again);
  });

  it('is not quoted because one page ends with its first word and the next begins with its last', () => {
    const first = paragraph('The rent is paid to the old mill today and never later than that.', { letters: 90 });
    const pages = [
      sheet(paragraph('The tenant keeps the garden in order. The barn is old')),
      sheet(paragraph('mill or no mill, the hedge is cut twice a year.')),
    ];
    const apart = pages.map(({ words }) => words);
    const own = redactedSheet(first, /old mill/g).words;
    const others = sheet([['Now the old mill is sold.', 50, 100]]).words;
    const again = finish(saidAgain([own, ...apart], others, () => false));
    expect([...again].map(i => others[i].text)).toEqual(['old', 'mill']);
  });

  it('is not quoted when it is a short name of which each part can be read somewhere', () => {
    const first = paragraph('The rent is paid to Bo Li today and never later than that.', { letters: 90 });
    const second = [...paragraph(HOUSE), ...paragraph('Bo keeps the garden. What Li paid to him is not known today.', { y: 200 })];
    const a = [redactedSheet(first, /paid to Bo Li today/g), sheet(second)];
    for (const told of both(a, [sheet(first), sheet([...second, ['Bo Li has the keys.', 50, 300]])])) {
      expect(told).toContain('has the keys');
      expect(told).not.toContain('Bo Li');
    }
  });

  it('is not quoted when a soft hyphen parts it at the end of a row', () => {
    const parted: Line[] = [
      ['The rent is paid in advance to Mar\u00AD', 50, 100],
      ['ker on the first day of the month.', 50, 114],
    ];
    const a = [redactedSheet(parted, /Mar\u00AD|ker(?= on)/g), sheet(paragraph(HOUSE))];
    for (const said of both(a, [sheet(parted), sheet([...paragraph(HOUSE), ['Marker has the keys.', 50, 300]])])) {
      expect(said).toContain('has the keys');
      expect(said).not.toContain('Marker');
    }
  });

  it('is not quoted in a script without spaces when it was moved and written anew', () => {
    const [house, roof] = ['房客应当保持花园整洁并每年修剪树篱两次。', '屋顶和外墙的修理由房东负责进行。'];
    const secret = '张伟明欠款九万八千元。';
    const now = '张伟明偿还五万二百元。';
    const wide = (text: string, y: number): Line => [text, 50, y];
    const a = [redactedSheet([wide(house, 100), wide(secret, 130), wide(roof, 160)], new RegExp(secret, 'g'))];
    const b = [sheet([wide(house, 100), wide(roof, 160)]), sheet([wide(now, 100)])];
    for (const said of both(a, b)) expect(said).not.toMatch(/[张伟明偿还五万二百]/u);
  });

  it('is not quoted when it is parted at the end of a row in either of the two', () => {
    const again: Line[] = [
      ['It has to do with Mar-', 50, 300],
      ['ker in the end.', 50, 314],
    ];
    for (const said of toldAgain('Marker', again)) expect(said).not.toMatch(/Mar|ker/);

    const parted: Line[] = [
      ['The rent is paid in advance to Mar-', 50, 100],
      ['ker on the first day of the month.', 50, 114],
    ];
    const a = [redactedSheet(parted, /Mar-|ker(?= on)/g), sheet(paragraph(HOUSE))];
    const other: Line[] = [
      ['The rent is paid in advance to Bis-', 50, 100],
      ['hop on the first day of the month.', 50, 114],
    ];
    for (const said of both(a, [sheet(other), sheet([...paragraph(HOUSE), ['MARKER has the keys.', 50, 300]])])) expect(said).not.toMatch(/marker|bis|hop/i);
  });
});

describe('what stands beside a redaction', () => {
  it.each([
    ['J.', 'J. Marker'],
    ['Mr.', 'Mr. Marker'],
    ['St.', 'St. Marker'],
    ['J.R.', 'J.R. Marker'],
    ['Ph.D.', 'Ph.D. Marker'],
    ['No.', 'No. 98417'],
    ['No.', 'No. Marker 12'],
    ['Bishop & Co.', 'Bishop & Co. Marker'],
    ['Bishop Jr.', 'Bishop Jr. Marker'],
  ])('is not quoted after a full stop that ends no sentence: %s', (secret, name) => {
    const [front, back] = ['The rent is paid to ', ' on Monday, and not before.'];
    const a = [redactedSheet([[front + secret + back, 50, 100]], new RegExp(secret.replaceAll('.', '\\.'), 'g'))];
    for (const said of both(a, [sheet([[front + name + back, 50, 100]])])) {
      expect(said).toContain('redacted in the open PDF');
      expect(said).not.toMatch(/Marker|98417/);
    }
  });

  it.each(['Marker.', 'Marker Ltd.', 'Marker & Co.', '“Marker.”', '(Marker.)', '5 p.m.'])('is told after one that ends a sentence: %s', secret => {
    const [front, back] = [`The rent is paid to ${secret}`, ' The keys are left at the door.'];
    const a = [redactedSheet([[front + back, 50, 100]], new RegExp(secret.replaceAll(/[.()]/g, '\\$&'), 'g'))];
    for (const said of both(a, [sheet([[`${front} It is due on Monday.${back}`, 50, 100]])])) expect(said).toContain('It is due on Monday.');
  });
});

describe('what stands under a redaction where the open document has nothing', () => {
  const at = (text: string, x: number, y: number): Line => [text, x, y];
  const table = (rows: readonly (readonly [string, string])[]) =>
    rows.map(([name, sum], i) => [at(name, 50, 100 + 20 * i), at(sum, 250, 100 + 20 * i)] as const);

  it('is not quoted from a cell of a table that is empty here', () => {
    const rows = table([
      ['Heating', '1,310'],
      ['Rent', ''],
      ['Water', '2,085'],
    ]);
    const a = sheet(
      rows.map(([name]) => name),
      { redactions: [{ x: 240, y: 88, w: 80, h: 60 }], hidden: rows.map(([, sum]) => sum).filter(([text]) => text) },
    );
    const b = sheet([...rows.flat().filter(([text]) => text), at('98,417', 250, 120)]);
    for (const said of both([a], [b])) {
      expect(said).toContain('redacted in the open PDF');
      expect(said).not.toContain('98,417');
    }
  });

  it('is not quoted from a row that is empty here, after a hidden sentence that is the same', () => {
    const [first, secret, last]: Line[] = [
      at(HOUSE.slice(0, 60), 50, 100),
      at('Marker has the keys.', 50, 120),
      at('The end of the lease is in May.', 50, 180),
    ];
    const a = sheet([first, last], { redactions: [{ x: 45, y: 108, w: 400, h: 50 }], hidden: [secret] });
    for (const said of both([a], [sheet([first, secret, at('Bishop owes 98,417.', 50, 140), last])])) expect(said).not.toMatch(/Marker|Bishop|98/);
  });
});

it('says something of a paragraph that was moved, or nothing, and never an empty line', () => {
  const [one, other] = ['Marker of the Hill and Bishop', 'Marker of the Dale and Carter'];
  const text = (word: string): string => `${one} ${word} ${other}.`;
  const a = [
    redactedSheet(
      [...paragraph(text('pays'), { letters: 100 }), ...paragraph(HOUSE, { y: 200 }), ...paragraph(ROOF, { y: 300 })],
      new RegExp(`${one}|${other}`, 'g'),
    ),
  ];
  const b = [sheet([...paragraph(HOUSE), ...paragraph(ROOF, { y: 200 }), ...paragraph(text('owes'), { y: 300, letters: 100 })])];
  for (const later of ['a', 'b'] as const)
    for (const line of toldOf(a, b, later)) {
      expect(line).not.toMatch(/: $/);
      expect(line).not.toMatch(/Marker|Hill|Bishop|Dale|Carter/);
    }
});

describe('what is redacted, and stands somewhere else in the other file as well', () => {
  it('hides what the new wording of it has in other sentences, too', () => {
    const last = paragraph('Whoever moves out hands over the keys on the last day of the month, and shows the meters.', { y: 400 });
    const secret = paragraph('Mr Marker of Linden Lodge holds 98,417 shares.', { y: 300 });
    const a = [
      redactedSheet([...paragraph(HOUSE), ...paragraph(ROOF, { y: 200 }), ...secret, ...last], /Mr|Marker|of(?= Linden)|Linden|Lodge|holds|98,417|shares\./g),
    ];
    const again = [['It comes to 55,210 in the end.', 50, 150] as const];
    const b = [
      sheet([...paragraph(HOUSE), ...again, ...paragraph(ROOF, { y: 200 }), ...last]),
      sheet([['Linden Lodge and Marker sold for 55,210 at last.', 50, 300]]),
    ];
    for (const said of both(a, b)) {
      expect(said).not.toContain('55,210');
      expect(said).toContain('in the end');
    }
  });

  it.each([
    ['98,417', '55,210'],
    ['Marker', 'Bishop'],
  ])('does not hide what is there now any less: %s for %s', (secret, now) => {
    const a = [
      redactedSheet(
        paragraph(`${HOUSE} The rent for the year comes to ${secret}. Gardener looks after it. ${ROOF}`, { letters: 100 }),
        /98,417|Marker|Gardener/g,
      ),
    ];
    const b = [sheet(paragraph(`${HOUSE} The rent for the year comes to ${now}. ${secret} Gardener looks after it. ${ROOF}`, { letters: 100 }))];
    for (const said of both(a, b)) expect(said).not.toMatch(new RegExp(`${secret}|${now}|Gardener`));
  });
});

describe('a new sentence that has something in it that is redacted', () => {
  const first = (name: string) => paragraph(`It was agreed with ${name} on Monday that the rent is paid in advance.`, { letters: 90 });
  const second = [...paragraph(HOUSE), ...paragraph(ROOF, { y: 200 })];
  const a = [redactedSheet(first('Marker'), /Marker/g), sheet(second)];
  const after = (...lines: Line[]) => both(a, [sheet(first('Bishop')), sheet([...second, ...lines])]);

  it('is told also when nothing of it may be read', () => {
    for (const said of after(['Marker must return the deposit within 14 days.', 50, 300])) {
      expect(said).toMatch(/Page 2: “\[redacted\][^”]*” was/);
      expect(said).not.toMatch(/Marker|Bishop/);
    }
  });

  it('does not take along the one after it, when it ends in quotation marks', () => {
    for (const said of after(['Marker said “we will leave.” The deposit rises to 900.', 50, 300])) expect(said).toContain('The deposit rises to 900.');
  });

  it('takes along the row below in a table when its cells go on there', () => {
    const cells: Line[] = [
      ['Marker must return the', 50, 300],
      ['Within 14 days', 250, 300],
      ['deposit to Baker', 50, 314],
      ['of the end', 250, 314],
    ];
    for (const said of after(...cells)) expect(said).not.toMatch(/Marker|Baker|deposit/);
  });

  it('takes along what follows a name that ends in a full stop', () => {
    for (const said of after(['Marker & Co. Solicitors must return the deposit.', 50, 300])) expect(said).not.toMatch(/Marker|Solicitors|deposit/);
  });

  it('is hidden as a whole also when the font of what was redacted does not say what its letters are', () => {
    const strange = '\uE012\uE013\uE014\uE015';
    const own = [redactedSheet(first(`Marker and ${strange}`), new RegExp(`Marker|${strange}`, 'g')), sheet(second)];
    const others = [sheet(first('Marker')), sheet([...second, ['Marker must return the deposit to Bishop.', 50, 300]])];
    for (const said of both(own, others)) expect(said).not.toMatch(/Marker|Bishop|deposit/);
  });

  it('does not take along the other rows of a table', () => {
    const rows = ['Archer', 'Baker', 'Marker', 'Cooper', 'Draper'].flatMap((name, i): Line[] => [
      [name, 50, 300 + 20 * i],
      [`${i + 1}40`, 250, 300 + 20 * i],
    ]);
    for (const said of after(...rows)) {
      for (const seen of ['Archer', 'Baker', 'Cooper', 'Draper 540']) expect(said).toContain(seen);
      expect(said).not.toContain('Marker');
    }
  });
});
