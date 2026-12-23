////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////////??

const APPS = join(__dirname, '../../..');

/** A file of the repository's apps, as text: what a page promises is held to what the code does. */
export const sourceOf = (path: string): string => readFileSync(join(APPS, path), 'utf8');

/** A source without its comments, so that a rule reads what the file does and not what it says. */
export const codeOf = (path: string): string => sourceOf(path).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');

/** Every TypeScript file under a folder of `apps` that ships: no test, and nothing that only the tests use. */
export const shippedFiles = (...folders: string[]): string[] =>
  folders.flatMap(folder =>
    readdirSync(join(APPS, folder), { recursive: true, encoding: 'utf8' })
      .filter(name => /\.tsx?$/.test(name) && !/\.d\.ts$|\.test\.tsx?$|(?:^|\/)test\//.test(name))
      .map(name => join(folder, name)),
  );
