// Puts the files that recognise text into public/ocr, so that the editor's own server has them and no page ever asks
// another host for one. They come out of the packages that pnpm-lock.yaml pins, and none of them is in the repository.
//
//   node scripts/ocr-files.mjs      before `next dev` and `next build` (package.json)
//
// The folder is named after what is in it, because a browser and nginx keep these files for a year. The editor knows the
// name from src/modules/recognition/domain/engineFiles.ts, and this stops when that is another one.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLIENT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES = join(CLIENT, 'node_modules');
const OUT = join(CLIENT, 'public/ocr');
const KNOWN_NAME = join(CLIENT, 'src/modules/recognition/domain/engineFiles.ts');

const LANGUAGES = ['eng', 'fra', 'deu', 'spa', 'ita', 'por', 'nld', 'pol'];

/** Where the engine's worker would go by itself when it is not told where its files are. The editor always tells it. */
const ELSEWHERE = [
  ['https://cdn.jsdelivr.net/npm/@tesseract.js-data/', './'],
  ['https://cdn.jsdelivr.net/npm/tesseract.js-core@v', './core-'],
];

const NOTICE = `Tesseract, which recognises text in pictures, as it runs in a browser.

worker.js                      tesseract.js, Apache License 2.0 (LICENSE-tesseract.js.txt, and for what is in it LICENSE-worker.txt)
core.js                        tesseract.js-core, Apache License 2.0 (LICENSE-tesseract.js-core.txt)
tesseract-core-simd-lstm.wasm  the same
*.traineddata.gz               the "best" models of tesseract-ocr/tessdata_best, Apache License 2.0, as @tesseract.js-data packs them

worker.js was changed: the two addresses of a public CDN that it falls back to were taken out, so that it can load nothing
from another host. The rest is as it was published.
`;

/** The worker with no other host's address in it. */
export const ownWorker = source => {
  const own = ELSEWHERE.reduce((text, [theirs, ours]) => {
    if (text.split(theirs).length !== 2)
      throw new Error(`The engine's worker does not name ${theirs} once, as it did. Read what it loads, and from where, before you change this.`);
    return text.replace(theirs, ours);
  }, source);
  const left = own.match(/\b(?:https?|wss?):\/\/[^\s"'`]+/);
  if (left) throw new Error(`The engine's worker names another host: ${left[0]}. Nothing in the editor may load from there.`);
  return own;
};

/** Every file, as it is served. */
export const engineFiles = () => {
  const from = (...path) => readFileSync(join(PACKAGES, ...path));
  return [
    ['worker.js', Buffer.from(ownWorker(from('tesseract.js/dist/worker.min.js').toString('utf8')))],
    ['core.js', from('tesseract.js-core/tesseract-core-simd-lstm.js')],
    ['tesseract-core-simd-lstm.wasm', from('tesseract.js-core/tesseract-core-simd-lstm.wasm')],
    ...LANGUAGES.map(language => [`${language}.traineddata.gz`, from('@tesseract.js-data', language, '4.0.0_best_int', `${language}.traineddata.gz`)]),
    ['LICENSE-tesseract.js.txt', from('tesseract.js/LICENSE.md')],
    ['LICENSE-tesseract.js-core.txt', from('tesseract.js-core/LICENSE')],
    ['LICENSE-worker.txt', from('tesseract.js/dist/worker.min.js.LICENSE.txt')],
    ['NOTICE.txt', Buffer.from(NOTICE)],
  ];
};

/** A name that changes with any of them. */
export const folderFor = files => {
  const hash = createHash('sha256');
  for (const [name, bytes] of files) hash.update(`${name}\n${bytes.length}\n`).update(bytes);
  return hash.digest('hex').slice(0, 12);
};

const main = () => {
  const files = engineFiles();
  const folder = folderFor(files);
  const known = readFileSync(KNOWN_NAME, 'utf8').match(/ENGINE_FOLDER = '([^']*)'/)?.[1];
  if (known !== folder) {
    throw new Error(
      `The files that recognise text are others now. Put ENGINE_FOLDER = '${folder}' in ${KNOWN_NAME}, where '${known}' is, and try recognising a scan before you release it.`,
    );
  }
  const target = join(OUT, folder);
  mkdirSync(OUT, { recursive: true });
  for (const other of readdirSync(OUT)) if (other !== folder) rmSync(join(OUT, other), { recursive: true });
  if (existsSync(target)) return;
  // Under its name only once it is whole: an install that was stopped half way must not be taken for one that was not.
  const unfinished = join(OUT, `${folder}.part`);
  mkdirSync(unfinished);
  for (const [name, bytes] of files) writeFileSync(join(unfinished, name), bytes);
  renameSync(unfinished, target);
  const megabytes = files.reduce((sum, [, bytes]) => sum + bytes.length, 0) / 1e6;
  console.log(`public/ocr/${folder}: ${files.length} files, ${megabytes.toFixed(1)} MB.`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
