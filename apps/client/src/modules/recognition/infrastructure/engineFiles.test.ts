////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { resolve } from 'node:path';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { ENGINE_FOLDER, ENGINE_PATH } from '../domain/engineFiles';
import { LANGUAGES } from '../domain/languages';
////////////////////////////////////////////////////////////////////////////////////////??

type Files = [name: string, bytes: Buffer][];
interface Script {
  ownWorker: (source: string) => string;
  engineFiles: () => Files;
  folderFor: (files: Files) => string;
}

/** What puts the engine's files where the editor's server has them, before each build. */
let script: Script;
let files: Files;
beforeAll(async () => {
  script = (await import(resolve(__dirname, '../../../../scripts/ocr-files.mjs'))) as Script;
  files = script.engineFiles();
});

const CDN = 'load("https://cdn.jsdelivr.net/npm/@tesseract.js-data/"); load("https://cdn.jsdelivr.net/npm/tesseract.js-core@v")';

describe('the files of the engine', () => {
  it('are what the editor asks for, in a folder that is called after what is in it', () => {
    expect(script.folderFor(files)).toBe(ENGINE_FOLDER);
    expect(ENGINE_PATH).toBe(`/app/ocr/${ENGINE_FOLDER}`);
    const names = files.map(([name]) => name);
    expect(names).toEqual(
      expect.arrayContaining(['worker.js', 'core.js', 'tesseract-core-simd-lstm.wasm', ...LANGUAGES.map(({ id }) => `${id}.traineddata.gz`)]),
    );
  });

  it('get another folder when one of them changes, because a browser keeps them for a year', () => {
    const others = files.map(([name, bytes]): Files[number] => [name, name === 'core.js' ? Buffer.concat([bytes, Buffer.from(' ')]) : bytes]);
    expect(script.folderFor(others)).not.toBe(ENGINE_FOLDER);
  });

  it('name no other host, in nothing that runs', () => {
    for (const [name, bytes] of files.filter(([one]) => /\.(js|wasm)$/.test(one)))
      expect([name, bytes.toString('latin1').match(/(?:https?|wss?):\/\/[\w.-]+/g)]).toEqual([name, null]);
  });

  it('come with their licences', () => {
    const text = (part: string) => files.filter(([name]) => name.includes(part)).map(([, bytes]) => bytes.toString('utf8'));
    expect(text('LICENSE')).toHaveLength(3);
    expect(text('NOTICE').join()).toContain('Apache License');
  });
});

describe('the worker of the engine', () => {
  it('loses the addresses that it would fall back to', () => {
    expect(script.ownWorker(CDN)).toBe('load("./"); load("./core-")');
  });

  it('stops the build when it names them otherwise, or names another host', () => {
    expect(() => script.ownWorker(CDN.replace('cdn.', ''))).toThrow(/does not name/);
    expect(() => script.ownWorker(`${CDN}; load("https://example.com/x.wasm")`)).toThrow(/names another host: https:\/\/example\.com/);
    expect(() => script.ownWorker(`${CDN}; open("wss://example.com")`)).toThrow(/names another host/);
  });
});
