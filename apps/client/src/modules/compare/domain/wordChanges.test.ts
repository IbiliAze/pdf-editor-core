////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { describe, expect, it } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { paragraph, redactedSheet, sheet, toldOf, type Line } from '../../../test/comparing';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { PageRead } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

const TERMS =
  'The tenant pays the rent within 30 days of the first day of each quarter. The landlord shall not be liable for loss of trade. Either side may end this lease by writing to the other three months before.';
const OTHERS = [
  'Repairs to the roof and to the outer walls are for the landlord to make, once the tenant has told him of what is wrong.',
  'The tenant keeps the garden in order, cuts the hedge twice a year, and leaves the old apple tree where it stands.',
  'No animals are kept in the house except for one cat, which the landlord has met and has nothing against.',
];
const page = (text: string, more: Line[] = []) => sheet([...paragraph(text), ...more]);

describe('what is the same', () => {
  it('says nothing of two documents with the same words', () => {
    expect(toldOf([page(TERMS)], [page(TERMS)])).toEqual([]);
  });

  it('says nothing of rows that end elsewhere, pages that end elsewhere, and words parted at the end of a row', () => {
    const wide = sheet(paragraph(TERMS, { letters: 80 }));
    expect(toldOf([wide], [page(TERMS)])).toEqual([]);
    const all = [TERMS, ...OTHERS].join(' ');
    const words = all.split(' ');
    const cut = (at: number) => [sheet(paragraph(words.slice(0, at).join(' '))), sheet(paragraph(words.slice(at).join(' ')))];
    expect(toldOf(cut(50), cut(62))).toEqual([]);
    const parted: Line[] = [
      ['The tenant pays the rent with-', 50, 100],
      ['in 30 days, within reason.', 50, 114],
    ];
    expect(toldOf([sheet(parted)], [sheet([['The tenant pays the rent within 30 days, within reason.', 50, 100]])])).toEqual([]);
  });

  it('says nothing of columns that are read as they stand', () => {
    const columns = (x: number) => sheet([...paragraph(TERMS, { letters: 40 }), ...paragraph(OTHERS.join(' '), { x, letters: 40 })]);
    expect(toldOf([columns(300)], [columns(320)])).toEqual([]);
  });
});

describe('other words', () => {
  it('says which number became which, with what it counts', () => {
    expect(toldOf([page(TERMS.replace('30', '60'))], [page(TERMS)])).toEqual(['Page 1: “30 days” became “60 days”']);
    expect(toldOf([page(TERMS.replace('30', '60'))], [page(TERMS)], 'b')).toEqual(['Page 1: “60 days” became “30 days”']);
  });

  it('says that “not” was taken out, and of what', () => {
    expect(toldOf([page(TERMS.replace('not ', ''))], [page(TERMS)])).toEqual(['Page 1: “not” was taken out of “landlord shall not be liable”']);
    expect(toldOf([page(TERMS)], [page(TERMS.replace('not ', ''))])).toEqual(['Page 1: “not” was put into “landlord shall not be liable”']);
  });

  it('says that a sentence was put in, as the sentence that it is', () => {
    const more = TERMS.replace('Either side', 'The landlord shall insure the house. Either side');
    expect(toldOf([page(more)], [page(TERMS)])).toEqual(['Page 1: “The landlord shall insure the house.” was put in']);
    // Now it ends with the words that the one before it ends with, and now it begins with those that the one after it begins with.
    const same = TERMS.replace('Either side', 'The landlord shall not be liable for loss of life and loss of trade. Either side');
    expect(toldOf([page(same)], [page(TERMS)])).toEqual(['Page 1: “The landlord shall not be liable for loss of life and loss of trade.” was put in']);
  });

  it('says once what was written anew, and not what is left of it by chance', () => {
    const anew = TERMS.replace(
      'Either side may end this lease by writing to the other three months before.',
      'This lease ends on the last day of May, unless both agree on a later one.',
    );
    const told = toldOf([page(anew)], [page(TERMS)]);
    expect(told).toHaveLength(1);
    expect(told[0]).toContain('became “This lease ends on the last day of May, unless both agree on a later one');
  });

  it('says that a space beside a figure was put in or taken out, because the figure is another one', () => {
    const rise = (by: string) => page(`The rent rises by ${by} percent in each year of the lease.`);
    expect(toldOf([rise('1 1/2')], [rise('11/2')])).toEqual(['Page 1: “11/2 percent” became “1 1/2 percent”']);
    expect(toldOf([rise('1 200')], [rise('1200')])).toEqual(['Page 1: “1200 percent” became “1 200 percent”']);
    expect(toldOf([rise('30 %')], [rise('30%')])).toEqual(['Page 1: “30% percent” became “30 % percent”']);
    expect(toldOf([rise('( 30 )')], [rise('(30)')])).toEqual(['Page 1: “(30)” became “( 30 )”']);
    // Between letters it is a matter of how the file was written, and so is a number that goes on in the next row.
    expect(toldOf([page('It is not with in the time.')], [page('It is not within the time.')])).toEqual([]);
    const parted: Line[] = [
      ['The rent of the years 2024-', 50, 100],
      ['2025 is paid.', 50, 114],
    ];
    expect(toldOf([sheet(parted)], [sheet([['The rent of the years 2024-2025 is paid.', 50, 100]])])).toEqual([]);
  });

  it.each([
    ['an address', 'See harbour.example/rent?year=', '2024&page=3 for the terms.', 'See harbour.example/rent?year=2024&page=3 for the terms.'],
    ['a file', 'It is in lease_', '2024_final.pdf by now.', 'It is in lease_2024_final.pdf by now.'],
    ['a long number', 'Pay to GB29NWBK601613', '31926819 by Friday.', 'Pay to GB29NWBK60161331926819 by Friday.'],
    ['a dash with spaces', 'The hours are 10 –', '12 on Friday.', 'The hours are 10 – 12 on Friday.'],
    ['a dash without', 'The hours are 10–', '12 on Friday.', 'The hours are 10–12 on Friday.'],
  ])('says nothing of the end of a row in the midst of %s', (_, first, second, whole) => {
    const parted: Line[] = [
      [first, 50, 100],
      [second, 50, 114],
    ];
    expect(toldOf([sheet(parted)], [sheet([[whole, 50, 100]])])).toEqual([]);
    expect(toldOf([sheet([[whole, 50, 100]])], [sheet(parted)])).toEqual([]);
  });

  it('takes the end of a row between two short numbers for a space', () => {
    const parted: Line[] = [
      ['The rent rises by 1', 50, 100],
      ['1/2 percent in each year.', 50, 114],
    ];
    const rise = (by: string): PageRead => sheet([[`The rent rises by ${by} percent in each year.`, 50, 100]]);
    expect(toldOf([sheet(parted)], [rise('1 1/2')])).toEqual([]);
    expect(toldOf([sheet(parted)], [rise('11/2')])).toHaveLength(1);
  });

  it('says that a mark was changed', () => {
    expect(toldOf([page(TERMS.replace('trade.', 'trade,'))], [page(TERMS)])).toEqual(['Page 1: “trade.” became “trade,”']);
  });

  it('finds what was changed in text from the right', () => {
    // As a file has it: the letters from the left, as they are drawn.
    const drawn = (text: string) =>
      [...text]
        .toReversed()
        .join('')
        .replace(/\d+/g, figures => [...figures].toReversed().join(''));
    const said = 'על השוכר לשלם את דמי השכירות תוך 30 ימים מיום קבלת החשבון';
    const other = said.replace('30', '60');
    expect(toldOf([sheet([[drawn(said), 50, 100]])], [sheet([[drawn(said), 50, 100]])])).toEqual([]);
    expect(toldOf([sheet([[drawn(other), 50, 100]])], [sheet([[drawn(said), 50, 100]])])).toEqual([
      'Page 1: “\u206830 ימים\u2069” became “\u206860 ימים\u2069”',
    ]);
  });

  it('reads the mark after a number in text from the right after it, where it stands to the left of it', () => {
    const drawn = (text: string) =>
      [...text]
        .toReversed()
        .join('')
        .replace(/\d[\d.,]*\d|\d/g, figures => [...figures].toReversed().join(''));
    const read = (text: string) => sheet([[drawn(text), 50, 100]]).words.map(word => word.text);
    expect(read('השכר הוא 98.5. הדייר משלם 1,200, ולא 30.')).toEqual(['השכר', 'הוא', '98.5', '.', 'הדייר', 'משלם', '1,200', ',', 'ולא', '30', '.']);
  });
});

describe('what was moved', () => {
  it('says that a paragraph was moved, and what was changed in it', () => {
    const [one, two, three] = OTHERS;
    const both = (texts: string[]) => page(`${TERMS} ${texts.join(' ')}`);
    expect(toldOf([both([three, one, two])], [both([one, two, three])])).toEqual([`Page 1: “${three}” was moved to another place on the page`]);
    const told = toldOf([both([three.replace('one cat', 'one dog'), one, two])], [both([one, two, three])]);
    expect(told).toHaveLength(2);
    expect(told.join()).toContain('“cat” became “dog”');
    expect(told.join()).toContain('was moved to another place');
  });
});

describe('pages', () => {
  const numbered = (texts: string[]) => texts.map((text, i) => page(text, [[`${i + 1}`, 300, 780]]));

  it('says that a page was put in or taken out, and that the numbers after it are others', () => {
    const [one, two, three] = OTHERS;
    const told = toldOf(numbered([TERMS, one, two, three]), numbered([TERMS, two, three]));
    expect(told).toEqual([
      'Page 2: This page was put in',
      'Page 3: The page numbers have changed, from “2” to “3” on this page, because pages before it were put in or taken out',
    ]);
    expect(toldOf(numbered([TERMS, two]), numbered([TERMS, one, two]))[0]).toBe('Page 2 of the earlier PDF: This page was taken out');
  });

  it('knows small Roman numbers for what they are, and a page that has only the head of the others', () => {
    const roman = ['i', 'ii', 'iii', 'iv', 'v'];
    const preface = (texts: string[]) =>
      texts.map((text, i) =>
        page(text, [
          ['Preface to the lease', 50, 30],
          [roman[i], 300, 780],
        ]),
      );
    const [one, two, three] = OTHERS;
    expect(toldOf(preface([TERMS, one, two, three]), preface([TERMS, two, three]))).toEqual([
      'Page 2: This page was put in',
      'Page 3: The page numbers have changed, from “ii” to “iii” on this page, because pages before it were put in or taken out',
    ]);
  });

  it('takes no figure in the first or last row of the text for the number of its page', () => {
    const days = (count: number, more: Line[] = []) =>
      sheet([[`Notice is given within ${count} days of the end.`, 50, 60], ...paragraph(OTHERS[1], { y: 74 }), ...more]);
    const told = toldOf([page(TERMS), page(OTHERS[0]), days(3)], [page(TERMS), days(2)]);
    expect(told).toEqual(['Page 2: This page was put in', 'Page 3: “2 days” became “3 days”']);
    // With a number under the text as well, that one is the number of the page.
    const all = toldOf(
      [page(TERMS, [['1', 300, 780]]), page(OTHERS[0], [['2', 300, 780]]), days(3, [['3', 300, 780]])],
      [page(TERMS, [['1', 300, 780]]), days(2, [['2', 300, 780]])],
    );
    expect(all).toContain('Page 3: “2 days” became “3 days”');
    expect(all.join()).toContain('The page numbers have changed, from “2” to “3”');
  });

  it('says what was put into a page that was moved, also when a sentence of it came from another page', () => {
    const [one, two] = OTHERS;
    const [moved, came] = ['The keys are given back on the last day of the lease, all three of them.', 'Bicycles stand in the yard and nowhere else.'];
    const more = 'The tenant pays for what he breaks.';
    const now = [page(`${one} ${moved} ${came} ${more}`), page(TERMS), page(two)];
    const before = [page(`${came} ${TERMS}`), page(two), page(`${one} ${moved}`)];
    const told = toldOf(now, before);
    expect(told.join()).toContain('This page was moved');
    expect(told.join()).toContain(more);
    expect(told.join()).toContain('“Bicycles stand in the yard and nowhere else.” was moved from page 1 of the earlier PDF to page 1 of the later one');
  });

  it('says that a page was moved', () => {
    const [one, two, three] = OTHERS.map(text => page(text));
    expect(toldOf([three, page(TERMS), one, two], [page(TERMS), one, two, three])).toEqual(['Page 1: This page was moved: it was page 4 and is page 1']);
  });

  it('says once what is the same on every page', () => {
    const headed = (heading: string) => [TERMS, ...OTHERS].map(text => page(text, [[heading, 50, 40]]));
    expect(toldOf(headed('Draft of May'), headed('Draft of June'))).toEqual(['Page 1: “June” became “May”, and the same on pages 2, 3 and 4']);
  });
});

describe('tables', () => {
  const table = (rows: (readonly [string, string, string])[]) =>
    sheet(
      rows.flatMap(([name, due, paid], i): Line[] => [
        [name, 50, 100 + i * 16],
        ...(due ? [[due, 250, 100 + i * 16] as const] : []),
        ...(paid ? [[paid, 400, 100 + i * 16] as const] : []),
      ]),
    );
  const ROWS = [
    ['Item', 'Due', 'Paid'],
    ['Rent', '1200', '1200'],
    ['Water', '85', ''],
    ['Heating', '310', '290'],
    ['Lift', '40', '40'],
  ] as const;

  it('says in which row a figure was changed, and each by itself', () => {
    const other = ROWS.map(row => [...row] as [string, string, string]);
    other[3] = ['Heating', '330', '295'];
    expect(toldOf([table(other)], [table([...ROWS])])).toEqual([
      'Page 1: “310” became “330” in the row “Heating”',
      'Page 1: “290” became “295” in the row “Heating”',
    ]);
  });

  it('says that a row was put in or taken out, as the row that it is', () => {
    const more = [...ROWS.slice(0, 3), ['Gas', '55', '60'] as const, ...ROWS.slice(3)];
    expect(toldOf([table(more)], [table([...ROWS])])).toEqual(['Page 1: “Gas 55 60” was put in']);
    expect(toldOf([table([...ROWS])], [table(more)])).toEqual(['Page 1: “Gas 55 60” was taken out']);
  });

  it('says that a figure stands in another column', () => {
    const other = ROWS.map(row => [...row] as [string, string, string]);
    other[2] = ['Water', '', '85'];
    expect(toldOf([table(other)], [table([...ROWS])])).toEqual(['Page 1: “85” in the row “Water” went into another column, further to the right']);
  });
});

describe('what is redacted', () => {
  it('says that a place is redacted, and never what the other file has there', () => {
    const full = 'The tenant is Marker Person of Hidden Street and pays 30 days after the bill.';
    const lines: Line[] = [
      ['The tenant is', 50, 100],
      ['and pays 60 days after the bill.', 50 + 5 * 'The tenant is Marker Person of Hidden Street '.length, 100],
    ];
    const redaction = { x: 50 + 5 * 14, y: 90, w: 5 * 30, h: 13 };
    const told = toldOf([sheet(lines, { redactions: [redaction] })], [sheet([[full, 50, 100]])]);
    expect(told.toSorted()).toEqual(['Page 1: This place is redacted in the open PDF and was not compared', 'Page 1: “30 days” became “60 days”']);
    expect(told.join()).not.toMatch(/Marker|Hidden|Person/);
  });

  it('does not say it of a paragraph that is redacted as a whole, however many rows it has', () => {
    const secret = paragraph('Marker Person lives in Hidden Street and owes the bank a sum that nobody else has to know of at all.', { y: 114 });
    const [first, last]: Line[] = [
      ['The tenant pays the rent within 30 days.', 50, 100],
      ['The landlord keeps the roof in order.', 50, 114 + 14 * secret.length],
    ];
    const told = toldOf([sheet([first, last], { redactions: [{ x: 45, y: 104, w: 320, h: 14 * secret.length }] })], [sheet([first, ...secret, last])]);
    expect(told).toEqual(['Page 1: This place is redacted in the open PDF and was not compared']);
    expect(
      toldOf([sheet([first, last], { redactions: [{ x: 45, y: 104, w: 320, h: 14 * secret.length }] })], [sheet([first, secret[0], last])]).join(),
    ).not.toMatch(/Marker|Hidden/);
  });

  it('does not say it of any row that a tall redaction goes over, with words on both sides of each', () => {
    const [starts, secrets, ends] = [
      ['The tenant is', 'He lives at an', 'His account is'],
      ['Marker Person', 'Hidden Street', 'Secret Number'],
      ['and pays 60 days late.', 'since last spring.', 'at a bank in town.'],
    ];
    const row = (i: number, isWhole: boolean): Line[] => [
      [starts[i], 50, 100 + 14 * i],
      ...(isWhole ? [[secrets[i], 130, 100 + 14 * i] as const] : []),
      [ends[i], 205, 100 + 14 * i],
    ];
    const rows = (isWhole: boolean) => [0, 1, 2].flatMap(i => row(i, isWhole));
    for (const by of [0, 40]) {
      const other = sheet(rows(true).map(([text, x, y]): Line => [text, x, y + by]));
      const told = toldOf([sheet(rows(false), { redactions: [{ x: 126, y: 90, w: 75, h: 42 }] })], [other]);
      expect(told.join()).not.toMatch(/Marker|Person|Hidden|Street|Secret|Number/);
      // It is one redaction, and is told once.
      expect(told).toEqual(['Page 1: This place is redacted in the open PDF and was not compared']);
    }
  });

  it('does not quote it beside a change that stands next to it, in a sentence, in a table, or in what was moved', () => {
    const [front, name, back] = ['The tenant is ', 'Marker Person', ' pays 30 days late.'];
    const at = (text: string, x: number, y = 100): Line => [text, 50 + 5 * x, y];
    const hidden = { x: 50 + 5 * front.length - 1, y: 91, w: 5 * name.length + 2, h: 12 };
    const other = sheet([at(front + name + back, 0)]);
    const beside = toldOf([sheet([at(front, 0), at(back.replace('30 ', ''), front.length + name.length)], { redactions: [hidden] })], [other]);
    expect(beside.join()).toContain('“30” was taken out of');
    expect(beside.join()).not.toMatch(/Marker|Person/);
    // The name of the row that a figure is in.
    const row = (figures: Line[]) => [at('Item', 0, 80), at('Due', 40, 80), ...figures];
    const told = toldOf(
      [sheet(row([at('40', 40), at('Rent', 0, 120), at('1200', 40, 120)]), { redactions: [{ x: 48, y: 91, w: 70, h: 12 }] })],
      [sheet(row([at('Marker', 0), at('40', 40), at('85', 70), at('Rent', 0, 120), at('1200', 40, 120)]))],
    );
    expect(told.join()).toContain('“85” was taken out');
    expect(told.join()).not.toContain('Marker');
    // A paragraph that was moved, with something redacted in it.
    const long = `${OTHERS[0]} Marker Person is told of it.`;
    const [above, under] = [paragraph(TERMS, { y: 100 }), paragraph(long, { y: 300 })];
    const last = under[under.length - 1];
    const place = last[0].indexOf('Marker');
    const moved = paragraph(long, { y: 60 }).map(([text, x, y]): Line => [text, x, y]);
    const cut = moved.flatMap(([text, x, y], i): Line[] =>
      i === moved.length - 1
        ? [
            [text.slice(0, place), x, y],
            [text.slice(place + 13), x + 5 * (place + 13), y],
          ]
        : [[text, x, y]],
    );
    const area = { x: 50 + 5 * place - 1, y: moved[moved.length - 1][2] - 9, w: 67, h: 12 };
    for (const later of ['a', 'b'] as const) {
      const said = toldOf([sheet([...cut, ...above], { redactions: [area] })], [sheet([...above, ...under])], later);
      expect(said.join()).toContain('was moved to another place');
      expect(said.join()).not.toMatch(/Marker|Person/);
    }
  });

  it('does not say it of a page that is redacted from top to bottom, and that nothing in the other file belongs beside', () => {
    const PLACE = 'This place is redacted in the open PDF and was not compared';
    const secret = 'Marker Person of Hidden Street owes the bank a sum that nobody has to know of.';
    const under = (text: string) => sheet([], { redactions: [{ x: 0, y: 0, w: 600, h: 800 }], hidden: paragraph(text) });
    const hidden = under(secret);
    expect(toldOf([page(TERMS), hidden], [page(`${TERMS} ${secret}`)])).toEqual(['Page 2: This page was put in', `Page 2: ${PLACE}`]);
    // Nor is it quoted beside a change that is a word away.
    const beside = toldOf(
      [page('The tenant pays the rent on time and'), under('Marker Person of Hidden Street')],
      [page('The tenant pays the rent on time 30 and Marker Person of Hidden Street')],
    );
    expect(beside.join()).toContain('“30” was taken out');
    expect(beside.join()).not.toMatch(/Marker|Hidden|Person/);
    // Of a redaction over a picture nobody knows what it says, and what stands so near to it may be a part of that.
    const picture = sheet([], { redactions: [{ x: 0, y: 0, w: 600, h: 800 }] });
    expect(toldOf([page(TERMS), picture], [page(`${TERMS} ${secret}`)])).toEqual(['Page 2: This page was put in', `Page 2: ${PLACE}`]);
    const near = toldOf(
      [page('The tenant pays the rent on time and'), picture],
      [page('The tenant pays the rent on time 30 and Marker Person of Hidden Street')],
    );
    expect(near).toEqual(['Page 2: This page was put in', `Page 2: ${PLACE}`]);
    // A part of it is written elsewhere as well, and the rest is still what was redacted.
    const again = toldOf([page(TERMS), hidden, page(OTHERS[0])], [page(`${TERMS} ${secret} ${OTHERS[0]} He lives in Secret Lane.`)]);
    expect(again.join()).toContain(PLACE);
    expect(again.join()).not.toMatch(/Marker|Hidden|Person/);
  });

  it('does not say it either when the text around it has gone elsewhere', () => {
    const lines: Line[] = [
      ['A new line that pushes all the others down the page.', 50, 60],
      ['The tenant is', 50, 160],
      ['and pays.', 180, 160],
    ];
    const told = toldOf(
      [sheet(lines, { redactions: [{ x: 116, y: 150, w: 62, h: 13 }] })],
      [sheet([['The tenant is Marker Person of Hidden Street and pays.', 50, 100]])],
    );
    expect(told.join()).not.toMatch(/Marker|Hidden|Person/);
    expect(told.join()).toContain('redacted in the open PDF');
  });

  const both = (now: Parameters<typeof toldOf>[0], before: Parameters<typeof toldOf>[1]) =>
    (['a', 'b'] as const).map(later => toldOf(now, before, later).join('\n'));

  it('does not quote it where the words beside it were changed, and it went to another page', () => {
    const [now, more] = ['The keys are handed to Marker of the Hill or the agent.', `${OTHERS[2]} ${OTHERS[0]} ${OTHERS[1]}`];
    const secret = /Marker of the Hill/g;
    const a = [page(`${TERMS} ${more}`), redactedSheet(paragraph(now), secret)];
    for (const name of ['Marker of the Hill', 'Bishop of the Dale', 'Bishop', 'Marker of the Dale'])
      for (const said of both(a, [page(`${TERMS} The keys are handed to ${name} or his agent.`)])) expect(said).not.toMatch(/Marker|Hill|Bishop|Dale/);
  });

  it('does not quote it at the end of a paragraph that was moved to another page', () => {
    const [start, secret] = ['The deposit is payable in full to', /Marker Person/g];
    const a = [redactedSheet([...paragraph(`${start} Marker Person.`), ...paragraph(TERMS, { y: 300 })], secret), page(OTHERS[0]), page(OTHERS[1])];
    for (const name of ['Marker Person', 'Bishop Person', 'Bishop of the Dale']) {
      const b = [page(TERMS), page(OTHERS[0]), page(`${OTHERS[1]} ${start} ${name}.`)];
      for (const said of both(a, b)) {
        expect(said).not.toMatch(/Marker|Person|Bishop|Dale/);
        expect(said).toMatch(/“The deposit is payable in full to[^”]*” was moved from page/);
      }
    }
  });

  it('does not quote it from the foot of a page that the other file has more', () => {
    const foot: Line[] = [['Marker Person', 50, 780]];
    const a = [TERMS, OTHERS[0], OTHERS[1]].map(text => redactedSheet([...paragraph(text), ...foot], /Marker Person/g));
    for (const name of ['Marker Person', 'Bishop Dale']) {
      const own: Line[] = [[name, 50, 780]];
      const b = [TERMS, OTHERS[0], OTHERS[1], OTHERS[2]].map(text => page(text, own));
      for (const said of both(a, b)) expect(said).not.toMatch(/Marker|Person|Bishop|Dale/);
      // And where the last page has nothing but the end of the text before it.
      const more = [TERMS, OTHERS[0], `${OTHERS[1].slice(0, 60)}`, OTHERS[1].slice(60)].map(text => page(text, own));
      for (const said of both(a, more)) expect(said).not.toMatch(/Marker|Person|Bishop|Dale/);
    }
  });

  it('does not quote it where the other file says it again', () => {
    const a = [redactedSheet(paragraph(`${TERMS} The agent of the house is Marker Person of Hidden Street.`), /Marker|Person|Hidden|Street/g)];
    const again = 'All letters go to Marker Person, and Marker’s letters to the MARKER-PERSON office of the house.';
    for (const said of both(a, [page(`${TERMS} The agent of the house is Marker Person of Hidden Street. ${again}`)])) {
      expect(said).toContain('All letters go to');
      expect(said).toContain('office of the house');
      expect(said).not.toMatch(/Marker|Person|Hidden/i);
    }
  });

  it('is no excuse for not telling what was taken out beside a page that was put in', () => {
    const more = `${OTHERS[0]} The new agent is Marker Person, and nobody else is to be asked. ${OTHERS[1]}`;
    const a = [page(TERMS), redactedSheet(paragraph(more), /Marker Person/g), page(OTHERS[2])];
    const [now] = both(a, [page(`${TERMS} Bicycles stand outside.`), page(OTHERS[2])]);
    expect(now).toContain('Page 2: This page was put in');
    expect(now).toContain('“Bicycles stand outside');
    expect(now).not.toContain('Repairs to the roof');
  });
});
