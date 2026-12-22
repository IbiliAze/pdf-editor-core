////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { APP_VERSION } from './version';
////////////////////////////////////////////////////////////////////////////////////////??

describe('APP_VERSION', () => {
  it("matches the package's version", () => {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '../package.json'), 'utf8')) as { version: string };
    expect(APP_VERSION).toBe(pkg.version);
  });
});
