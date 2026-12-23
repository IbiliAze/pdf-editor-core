////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { fileOf, installEngine, openBytes, openWritten } from '../../../test/engine';
import { madeElsewhere, type MadeElsewhere } from '../../../test/files';
import { unzipped } from '../../../test/unzip';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { duplicatePages } from '../../pages/application/pageActions';
import { insertPdf } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { writeTables } from './writeTables';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => {
  installEngine();
  editorWith();
});

const said = vi.fn();
const tablesOf = async (name?: MadeElsewhere, fileName?: string): Promise<Record<string, string[]>> => {
  if (name) await openBytes(await madeElsewhere(name), `${name}.pdf`);
  const { bytes, extension } = await writeTables(exportStateOf(), { tell: said, fileName });
  const files = extension === 'zip' ? await unzipped(bytes) : new Map([['', bytes as Uint8Array]]);
  return Object.fromEntries([...files].map(([file, one]) => [file, new TextDecoder('utf-8', { ignoreBOM: true }).decode(one).split('\r\n')]));
};

describe('the tables of a page, as other programs make them', () => {
  it('are found by the lines around their cells, and by columns alone: Chrome', async () => {
    expect(await tablesOf('table-chrome')).toEqual({
      'table-chrome table 1.csv': [
        '\uFEFFItem,Contractor,Budget,Spent',
        'Dredging,North Sea Works,"120,000","118,450"',
        '"Lamps and the cables that lead to them, with the digging",Bright & Sons,"14,000","15,210"',
        '"Paint, ""sea grey""",Own crew,900,-655',
        '',
      ],
      'table-chrome table 2.csv': ['\uFEFFName,Role,Since', 'A. Example,Harbour master,2011', 'B. Sample,Crane driver,2019', 'C. Specimen,Clerk,2022', ''],
    });
    expect(said).toHaveBeenLastCalledWith('2 tables were found, on page 1.');
  });

  it('are found when one line is all they have: Typst', async () => {
    const { 'table-typst table 1.csv': times, 'table-typst table 2.csv': prices } = await tablesOf('table-typst');
    expect(times).toEqual([
      '\uFEFFLeaves,Arrives,Boat,Remarks',
      '06:30,07:15,Anna,Not in January',
      '09:00,09:45,Berta,',
      '12:15,13:00,Anna,"Takes bicycles, up to ten of them, when the weather allows it and nobody has asked for the deck"',
      '17:40,18:25,Berta,',
      '',
    ]);
    expect(prices).toEqual(['\uFEFFTicket,Single,Return', 'Grown-up,€4.50,€8.00', 'Child under 12,€2.00,€3.50', 'Bicycle,€1.50,€3.00', 'Dog,free,free', '']);
  });

  it('are found when they have no line at all: macOS', async () => {
    expect(await tablesOf('table-quartz')).toEqual({
      '': [
        '\uFEFFDescription,Hours,Rate,Amount',
        'Design,12,£80.00,£960.00',
        'Build,30,£85.00,"£2,550.00"',
        'Discount,1,-£5.00,-£5.00',
        ',,Total,"£3,505.00"',
        '',
      ],
    });
    expect(said).toHaveBeenLastCalledWith('One table was found, on page 1.');
  });
});

it('makes no table of a letter in two columns, though two addresses stand side by side at its head', async () => {
  await expect(tablesOf('letter-chrome')).rejects.toThrow('No table was found in these pages');
});

it('takes a table that goes on over the page for one, and tells which pages it is on', async () => {
  const head: [string, number, number][] = [
    ['Day', 40, 250],
    ['Ships', 150, 250],
    ['Tonnes', 260, 250],
  ];
  const rows = (from: number): [string, number, number][] =>
    Array.from({ length: 5 }, (_, i): [string, number, number][] => [
      [`${from + i} May`, 40, 230 - 20 * i],
      [String(from + i * 7), 150, 230 - 20 * i],
      [String(900 + from + i), 260, 230 - 20 * i],
    ]).flat();
  await openWritten([{ lines: [['A letter goes before it.', 40, 200]] }, { lines: [...head, ...rows(1)] }, { lines: [...head, ...rows(6)] }], 'log.pdf');
  const { '': table } = await tablesOf();
  expect(table).toHaveLength(1 + 10 + 1);
  expect(table.slice(5, 8)).toEqual(['5 May,29,905', '6 May,6,906', '7 May,13,907']);
  expect(said).toHaveBeenLastCalledWith('One table was found, on pages 2 and 3.');
});

it('takes the tables of two files for two, and those of a page that is there twice, though each says the same around it', async () => {
  const page = {
    lines: [
      ['Monthly report', 40, 270],
      ...['Day', 'Ships', 'Tonnes', '1 May', '29', '905', '2 May', '6', '906', '3 May', '13', '907'].map((cell, i) => [
        cell,
        40 + 110 * (i % 3),
        230 - 20 * Math.floor(i / 3),
      ]),
    ] as [string, number, number][],
  };
  const bytes = await openWritten([page], 'may.pdf');
  await insertPdf(fileOf(bytes, 'june.pdf'), openDocument.get().pages[0].id);
  await openDocument.get().ensureAllPageText();
  expect(Object.keys(await tablesOf())).toEqual(['may table 1.csv', 'may table 2.csv']);

  await openBytes(bytes, 'may.pdf');
  duplicatePages([openDocument.get().pages[0].id]);
  await openDocument.get().ensureAllPageText();
  expect(Object.keys(await tablesOf())).toEqual(['may table 1.csv', 'may table 2.csv']);
});

it('calls the tables in a zip what the download was called', async () => {
  expect(Object.keys(await tablesOf('table-chrome', 'spending'))).toEqual(['spending table 1.csv', 'spending table 2.csv']);
});
