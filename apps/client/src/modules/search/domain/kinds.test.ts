////////////////////////////////////////////////////////////////////////////////////??TEST
import { fairWork, workOf } from '../../../test/work';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { passesLuhn } from './cards';
import { passesMod97 } from './identifiers';
import { kindsIn, KINDS, type KindId } from './kinds';
import { BREAK, GAP, SEAM } from './strips';
////////////////////////////////////////////////////////////////////////////////////////??

// Nothing here is anybody's. The card numbers are those that the card companies publish for testing, the telephone numbers
// are of the ranges that Ofcom keeps free for films, the IBANs are the examples of their registry, and AB123456C is the
// one that forms print.

const found = (text: string, kind: KindId): string[] =>
  kindsIn(text)
    .filter(place => place.kind === kind)
    .map(({ from, to }) => text.slice(from, to));

/** What is found in each of these, which is written as the text and, where that is not all of it, the part that is meant. */
const finds = (kind: KindId, examples: readonly (string | readonly [text: string, ...parts: string[]])[]) =>
  it.each(examples.map(example => (typeof example === 'string' ? ([example, [example]] as const) : ([example[0], example.slice(1)] as const))))(
    '%s',
    (text, parts) => expect(found(text, kind)).toEqual(parts),
  );
/** Nothing of any kind is found in these. */
const findsNothing = (examples: readonly string[]) => it.each(examples)('%s', text => expect(kindsIn(text)).toEqual([]));

describe('email addresses', () => {
  describe('are', () => {
    finds('email', [
      'jane@example.com',
      'jane.doe+bills@mail.example.co.uk',
      'O’Brien@example.com',
      "o'brien_7@example.org",
      'JANE@EXAMPLE.COM',
      'δοκιμή@παράδειγμα.example',
      'jane@xn--e1afmkfd.xn--p1ai',
      ['Write to jane@example.com.', 'jane@example.com'],
      ['mailto:jane@example.com?subject=Hello', 'jane@example.com'],
      ['<jane@example.com>, "tom@example.org"; (a.b@example.net)', 'jane@example.com', 'tom@example.org', 'a.b@example.net'],
      ['a@example.com/b@example.com', 'a@example.com', 'b@example.com'],
      ['It is jane@example.com.2024', 'jane@example.com'],
      ["'jane@example.com'", 'jane@example.com'],
      ['- jane@example.com -', 'jane@example.com'],
    ]);
  });

  describe('are not', () => {
    findsNothing([
      '@janedoe',
      'jane@localhost',
      'meet @ noon',
      '3 boxes @ 4.50',
      '2@3.50',
      'icon@2x.png',
      'a @ b.c',
      '@example.com',
      'jane@',
      '@',
      '@@@@',
      'jane@.com',
    ]);
  });

  describe('go on in the next row', () => {
    finds('email', [
      `jane.doe@${BREAK}example.com`,
      `jane.doe${BREAK}@example.com`,
      `jane@mail.${BREAK}example.com`,
      `jane@mail${BREAK}.example.com`,
      `jane@exam${BREAK}ple.com`,
      `jane@exam-${BREAK}ple.com`,
      `mary-${BREAK}jane@example.com`,
      `jane@example.co.${BREAK}uk`,
      [`Write to jane@exam${BREAK}ple.com today`, `jane@exam${BREAK}ple.com`],
    ]);
  });

  describe('do not take in what only stands beside them', () => {
    finds('email', [
      [`Example Ltd.${BREAK}jane@example.com`, 'jane@example.com'],
      [`jane@example.com${BREAK}The next row`, 'jane@example.com'],
      [`jane@example.com.${BREAK}The next row`, 'jane@example.com'],
      [`jane@example.com${SEAM}1 says`, 'jane@example.com'],
    ]);
  });

  it('are read over a change of size in the middle', () => {
    expect(found(`Jane${SEAM}@exam${SEAM}ple.com`, 'email')).toEqual([`Jane${SEAM}@exam${SEAM}ple.com`]);
  });
});

describe('telephone numbers', () => {
  describe('of the UK are', () => {
    finds('phone', [
      '020 7946 0958',
      '02079460958',
      '0207 946 0958',
      '020-7946-0958',
      '020.7946.0958',
      '(020) 7946 0958',
      '(01632) 960123',
      '01632 960 123',
      '01632 960123',
      '01632/960123',
      '01632.960123',
      '01632 96012',
      '0113 496 0123',
      '07700 900123',
      '07700 900 123',
      '07700900123',
      '07 700 900 123',
      '0808 157 0123',
      '0800 123 456',
      '03069 990123',
      '0909 879 0123',
      '020 7946 0958 ext. 12',
      '020 7946 0958 x123',
      '01632 960123/4',
      ['Tel:02079460958', '02079460958'],
      ['Tel02079460958', '02079460958'],
      ['T: 020 7946 0958 F: 020 7946 0959', '020 7946 0958', '020 7946 0959'],
      ['020 7946 0958 020 7946 0959', '020 7946 0958', '020 7946 0959'],
      ['020 7946 0958/020 7946 0959', '020 7946 0958', '020 7946 0959'],
      ['02079460958/02079460959', '02079460958', '02079460959'],
      ['02079460958,jane,07700900123', '02079460958', '07700900123'],
      ['Phone number: 01632960123', '01632960123'],
      ['Customer contact no. 01632960123', '01632960123'],
      ['Ref 07700900123', '07700900123'],
      ['Order placed from 01632 960123.', '01632 960123'],
      ['London020 7946 0958Email', '020 7946 0958'],
      ['02079460958Email', '02079460958'],
      [`020 7946 0958${SEAM}1`, '020 7946 0958'],
      [`Tel 020${GAP}7946${GAP}0958`, `020${GAP}7946${GAP}0958`],
      ['Phone 0 7 7 0 0 9 0 0 1 2 3', '0 7 7 0 0 9 0 0 1 2 3'],
      [`020 7946${BREAK}0958 or`, `020 7946${BREAK}0958`],
      [`020 7946-${BREAK}0958`, `020 7946-${BREAK}0958`],
      [`07700${BREAK}900123`, `07700${BREAK}900123`],
    ]);
  });

  describe('of anywhere, with the code of the country, are', () => {
    finds('phone', [
      '+44 20 7946 0958',
      '+442079460958',
      '+44 (0)20 7946 0958',
      '+44 (0) 20 7946 0958',
      '+44(0)2079460958',
      '+44 0 20 7946 0958',
      '+44 020 7946 0958',
      '(+44) 20 7946 0958',
      '+44-20-7946-0958',
      '+44 7700 900123',
      '+44 7700 900 123',
      '0044 20 7946 0958',
      '00442079460958',
      '00 44 20 7946 0958',
      '447700900123',
      '44 7700 900123',
      '+1 202 555 0123',
      '+1 (202) 555-0123',
      '+1.202.555.0123',
      '+12025550123',
      '+33 1 99 00 12 34',
      '+33 (0)1 99 00 12 34',
      '0033 1 99 00 12 34',
      '+49 30 23125 012',
      '+39 06 1234 5678',
      '+353 20 910 1234',
      '+61 2 5550 1234',
      '+91 99999 12345',
      '+971 4 123 4567',
      ['+44 20 7946 0958, 9 to 5', '+44 20 7946 0958'],
      ['+44 20 7946 0958 2024', '+44 20 7946 0958'],
      ['+49 30 23125012 (24 hours)', '+49 30 23125012'],
      [`+49 30 23125012${GAP}2024`, '+49 30 23125012'],
      [`+44 20 7946${BREAK}0958`, `+44 20 7946${BREAK}0958`],
      [`+44 20${GAP}7946 0958`, `+44 20${GAP}7946 0958`],
    ]);
  });

  describe('are not', () => {
    findsNothing([
      // Dates and times.
      '01/02/2024',
      '01.02.2024 12:30',
      '01-02-2024 1130',
      '2024-01-02',
      '2024-01-02T10:30:00',
      '01 02 2024 12 34',
      '12 March 2024, 0900 to 1700',
      '20240102113000',
      // Prices and other amounts.
      '£1,234.56',
      '£0800.00',
      '0.12345678901',
      '1 020 794.60',
      '+12.5 %',
      '+10 000 000',
      '+20 000 000',
      '+5 000 000',
      '0123.456789',
      // Invoices, orders, accounts and what looks like them.
      'INV-02079460958',
      'INV-0203 456 7890',
      'INV/01632960123',
      'Invoice 01632960123',
      'Invoice no. 01632960123',
      'Order number: 0203-456-7890',
      'Ref: 01632960123',
      'Account 01234567890',
      '#01632960123',
      '2024-01632960123',
      '2024/01632960123',
      '01632960123-01',
      'A01632960123',
      '01632960123A',
      '01632960123.55',
      '0123456789012',
      '01234567',
      '0012345678',
      '000012345678',
      'GB 012 3456 78',
      'ISBN 978-0-19-852663-6',
      '04-00-04 12345678',
      'Order 447712345678',
      '44 7123 45678',
      // Tables, axes and boxes.
      '0 1 2 3 4 5 6 7 8 9 10',
      '0 1 2 3 4 5 6 7 8 9',
      '0 1 1 0 1 0 0 1 0 1 1',
      '00 10 20 30 40 50 60',
      '0 20 40 60 80 100 120',
      `01234${GAP}567890`,
      '192.168.0.1',
      '0121 12 3 4 5 6',
    ]);
  });
});

describe('card numbers', () => {
  const PUBLISHED = {
    Visa: '4111111111111111',
    'Visa, another': '4012888888881881',
    Mastercard: '5555555555554444',
    'Mastercard of the newer range': '2223003122003222',
    'American Express': '378282246310005',
    Discover: '6011111111111117',
    Diners: '30569309025904',
    'Diners in the United States': '38520000023237',
    JCB: '3530111333300000',
    Maestro: '6759649826438453',
    'UnionPay, of 19 digits': '6205500000000000004',
  };

  it.each(Object.entries(PUBLISHED))('are found in one piece, in fours, and with hyphens: %s', (_name, card) => {
    const fours = card.match(/.{1,4}/g) ?? [];
    for (const written of [card, fours.join(' '), fours.join('-'), fours.join('  '), fours.join(GAP), [...card].join(' ')])
      expect(found(`Card ${written}, thank you`, 'card')).toEqual([written]);
  });

  describe('are', () => {
    finds('card', [
      '3782 822463 10005',
      '3056 930902 5904',
      '411111 1111111111',
      '4111 11111111 1111',
      ['VISA4111111111111111', '4111111111111111'],
      ['4111111111111111,12/27,123', '4111111111111111'],
      ['4111 1111 1111 1111 12/27', '4111 1111 1111 1111'],
      ['2 x 4111 1111 1111 1111.', '4111 1111 1111 1111'],
      ['5555 5555 5555 4444 4111 1111 1111 1111', '5555 5555 5555 4444', '4111 1111 1111 1111'],
      ['Card of 2027 4111 1111 1111 1111', '4111 1111 1111 1111'],
      ['Visa 4222222222222', '4222222222222'],
      [`Card 4111 1111${BREAK}1111 1111`, `4111 1111${BREAK}1111 1111`],
      [`4111-1111-${BREAK}1111-1111`, `4111-1111-${BREAK}1111-1111`],
      [`4111${SEAM}1111 1111${GAP}1111`, `4111${SEAM}1111 1111${GAP}1111`],
    ]);
  });

  describe('are not', () => {
    findsNothing([
      // One digit away from one.
      '4111 1111 1111 1112',
      '4111111111111112',
      '3782 822463 10006',
      // No card begins like this, though the sum is right.
      '1111 1111 1111 1117',
      '0000 0000 0000 0000',
      '8944 0000 0000 0000',
      // Too short, too long, and digits of a fraction.
      '4111 1111 1111',
      '41111111111111111111111',
      '0.4111111111111111',
      '4111111111111111.5',
      // The code under the stripes of a tin.
      '4222222222222',
      '4006381333931',
      // Columns of a table.
      '4200 4300 4400 4500 4600 4700 4800 4900 5000 5100 5200 5300',
      '12 411 111 111 111 1111 30',
      `4111 1111${GAP}11 11 1111`,
      '**** **** **** 1111',
    ]);
  });

  it('are told by their last digit', () => {
    expect(passesLuhn('4111111111111111')).toBe(true);
    for (let digit = 2; digit < 10; digit += 1) expect(passesLuhn(`411111111111111${digit}`)).toBe(false);
  });
});

describe('National Insurance numbers', () => {
  describe('are', () => {
    finds('insurance', [
      'AB123456C',
      'AB 12 34 56 C',
      'AB 123456 C',
      'AB-12-34-56-C',
      'A B 1 2 3 4 5 6 C',
      'ab123456c',
      'ab 12 34 56 c',
      'AB 12 34 56',
      ['NI number: AB123456', 'AB123456'],
      ['National Insurance no AB 123456.', 'AB 123456'],
      ['NINO:AB123456D', 'AB123456D'],
      ['AB 12 34 56 are the digits', 'AB 12 34 56'],
      [`AB 12 34${BREAK}56 C`, `AB 12 34${BREAK}56 C`],
      [`AB${GAP}12${GAP}34${GAP}56${GAP}C`, `AB${GAP}12${GAP}34${GAP}56${GAP}C`],
    ]);
  });

  describe('are not', () => {
    findsNothing([
      // Letters that are never among the first two, and O as the second.
      ...['DA', 'FA', 'IA', 'QQ', 'UA', 'VA', 'AD', 'AF', 'AI', 'AQ', 'AU', 'AV', 'AO'].map(letters => `${letters} 12 34 56 C`),
      // Pairs that were never given out.
      ...['BG', 'GB', 'KN', 'NK', 'NT', 'TN', 'ZZ'].map(letters => `${letters}123456A`),
      // No such letter at the end.
      'AB123456E',
      'AB 123456 Z',
      // References.
      'AB123456',
      'SC123456',
      'CN 123456',
      'PO 12 34 56',
      'INV123456A',
      'XAB123456C',
      'AB123456CD',
      'AB1234567C',
      'or 123456 b',
      'AB 12345 C',
    ]);
  });
});

describe('IBANs', () => {
  const PUBLISHED = [
    'GB29NWBK60161331926819',
    'DE89370400440532013000',
    'FR1420041010050500013M02606',
    'NL91ABNA0417164300',
    'IE29AIBK93115212345678',
    'ES9121000418450200051332',
    'IT60X0542811101000000123456',
    'NO9386011117947',
    'PL61109010140000071219812874',
    'MT84MALT011000012345MTLCAST001S',
  ];

  it.each(PUBLISHED)('are found with spaces and without: %s', iban => {
    const fours = (iban.match(/.{1,4}/g) ?? []).join(' ');
    for (const written of [iban, fours, fours.replaceAll(' ', '-'), iban.toLowerCase(), [...iban].join(' ')])
      expect(kindsIn(`Pay to ${written}, please`)).toEqual([{ kind: 'iban', from: 7, to: 7 + written.length }]);
  });

  describe('are', () => {
    finds('iban', [
      ['IBANGB29NWBK60161331926819', 'GB29NWBK60161331926819'],
      ['IBAN: GB29 NWBK 6016 1331 9268 19 BIC NWBKGB2L', 'GB29 NWBK 6016 1331 9268 19'],
      [`GB29 NWBK 6016${BREAK}1331 9268 19`, `GB29 NWBK 6016${BREAK}1331 9268 19`],
      ['GB29NWBK60161331926819 and GB29NWBK60161331926819', 'GB29NWBK60161331926819', 'GB29NWBK60161331926819'],
    ]);
  });

  describe('are not', () => {
    findsNothing([
      // Two digits changed places, and one was changed.
      'GB29 NWBK 6016 1331 9268 91',
      'GB28 NWBK 6016 1331 9268 19',
      // Too short, too long, and of no country.
      'GB29 NWBK 6016 1331 9268 1',
      'GB29NWBK601613319268191',
      'QX29 NWBK 6016 1331 9268 19',
      'GB29 NWBK, 6016 1331 9268 19',
      'XGB29NWBK60161331926819',
    ]);

    it('words that happen to pass the sum', () => {
      const prose = Array.from({ length: 97 }, (_, day) => `no ${String(day).padStart(2, '0')} march 2024 we`);
      expect(prose.flatMap(text => kindsIn(text))).toEqual([]);
      expect(prose.some(text => passesMod97(text.replaceAll(' ', '').toUpperCase()))).toBe(true);
    });
  });
});

describe('text that was recognised in a picture', () => {
  const inPicture = (text: string) => kindsIn(text, true).map(({ kind, from, to }) => [kind, text.slice(from, to)]);

  it.each([
    ['card', '4111 1111 1111 1112'],
    ['card', '4111-1111-1111-1112'],
    ['card', '3782 822463 10006'],
    ['iban', 'GB29 NWBK 6016 1331 9268 91'],
    ['iban', 'GB28NWBK60161331926819'],
  ])('may have a digit misread, so its check digits are not asked: %s, %s', (kind, written) => {
    expect(inPicture(`Paid with ${written}, thank you`)).toEqual([[kind, written]]);
    expect(kindsIn(`Paid with ${written}, thank you`)).toEqual([]);
  });

  it.each([
    // Not as a card is printed, or not as one begins.
    '4111111111111112',
    '41111111 11111112',
    '1111 1111 1111 1112',
    // Columns of a table, and part of a longer row.
    '4200 4300 4400 4500 4600 4700 4800 4900 5000 5100 5200 5300',
    `4200${GAP}4300${GAP}4400${GAP}4501`,
    '4111 1111 1111 1112 1111',
    '12 3782 822463 10006',
    // Of no country, or not of its length.
    'QX29 NWBK 6016 1331 9268 91',
    'GB28 NWBK 6016 1331 9268 1',
    'no 28 march 2024 we',
  ])('is still no number that only looks a little like one: %s', written => expect(inPicture(written)).toEqual([]));

  it('has what is right told as it is anywhere', () => {
    expect(inPicture('5555 5555 5555 4444 4111 1111 1111 1111')).toEqual([
      ['card', '5555 5555 5555 4444'],
      ['card', '4111 1111 1111 1111'],
    ]);
  });

  it('has the whole of an IBAN that is right, whatever stands before it', () => {
    // From here on it would be as long as a Swedish one, and end in the middle of the other.
    expect(inPicture('SE 12 GB29 NWBK 6016 1331 9268 19')).toEqual([['iban', 'GB29 NWBK 6016 1331 9268 19']]);
  });

  it('has everything of two that may each be one, when neither is right', () => {
    const row = 'SE 12 GB29 NWBK 6016 1331 9268 91';
    const places = kindsIn(row, true).filter(({ kind }) => kind === 'iban');
    expect(Math.min(...places.map(({ from }) => from))).toBe(0);
    expect(Math.max(...places.map(({ to }) => to))).toBe(row.length);
  });

  it('has both of two that stand side by side, whichever was misread', () => {
    for (const text of ['5555 5555 5555 4444 4111 1111 1111 1112', '5555 5555 5555 4445 4111 1111 1111 1111', '5555 5555 5555 4445 4111 1111 1111 1112'])
      expect(inPicture(text)).toEqual([
        ['card', text.slice(0, 19)],
        ['card', text.slice(20)],
      ]);
  });
});

describe('what looks like two kinds', () => {
  it('is told once, as the surer of them', () => {
    // These digits of the IBAN alone would be a telephone number.
    expect(kindsIn('NL02 ABNA 0123 4567 89').map(({ kind }) => kind)).toEqual(['iban']);
    expect(kindsIn('0123 4567 89').map(({ kind }) => kind)).toEqual(['phone']);
  });

  it('comes in the order of the text', () => {
    expect(kindsIn('07700 900123, jane@example.com, 4111 1111 1111 1111, 0113 496 0123').map(({ kind }) => kind)).toEqual(['phone', 'email', 'card', 'phone']);
  });

  it('has a name for each', () => {
    expect(new Set(KINDS.map(({ label }) => label)).size).toBe(KINDS.length);
  });
});

describe('an ordinary page of business', () => {
  it('gives nothing but what is there', () => {
    const page = [
      'Example Ltd, 12 High Street, Company number 01234567, VAT GB 123 4567 89',
      'Invoice 2024-000123 of 01.02.2024, due 02/03/2024, order 4500012345, customer 0010023456',
      'Item 0123456 Widget 12 x 4.50 = 54.00; EAN 4006381333931; batch 20240102-01',
      '2019 2020 2021 2022 2023 2024 1,200 1,300 1,450 1,500 1,620 1,700',
      'Sort code 04-00-04, account 12345678, reference RF18 5390 0754 7034 1',
      'Total 1 234 567.89, 0800 to 1700, rooms 0101 0102 0103 0104, pages 12-34',
      'Call 01632 960123 or write to accounts@example.com',
    ].join('\n');
    const all = page.split('\n').flatMap(line => kindsIn(line).map(({ from, to }) => line.slice(from, to)));
    expect(all).toEqual(['01632 960123', 'accounts@example.com']);
  });
});

describe('a very long line', () => {
  const LENGTH = 100_000;
  it.each([
    ['of one letter', 'a'],
    ['of one digit', '4'],
    ['of digits with spaces', '4 '],
    ['of noughts', '0'],
    ['of noughts with spaces', '0 '],
    ['of 07', '07'],
    ['of telephone numbers that are never finished', '07700 90012 '],
    ['of fours', '4111 '],
    ['of @', '@'],
    ['of letters and @', 'a@'],
    ['of domains that never end', 'a@a.'],
    ['of dots', '.'],
    ['of plus signs', '+'],
    ['of plus signs and digits', '+4 '],
    ['of the beginnings of an IBAN', 'GB29 '],
    ['of letters of an IBAN', 'GB29NWBK'],
    ['of the beginnings of a National Insurance number', 'AB 12 34 5'],
    ['of capitals with spaces', 'A '],
    ['of brackets', '(0)'],
    ['of spaces', ' '],
    ['of hyphens', '-'],
    ['of rows', `1${BREAK}`],
  ])('%s is searched in a moment', (_name, piece) => {
    const search = (length: number): unknown => kindsIn(piece.repeat(Math.ceil(length / piece.length)));
    // An expression that tries every beginning with every end takes minutes.
    const fair = fairWork(search, LENGTH);
    expect(workOf(() => search(LENGTH))).toBeLessThan(fair);
  });
});
