////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
//////////////////////////////////////////////////////////////////////////////////??CONFIG
import { loadEnvFile } from './load-env-file';
////////////////////////////////////////////////////////////////////////////////////////??

describe('loadEnvFile', () => {
  let root: string;
  const keys = ['PDF_LOAD_TEST_A', 'PDF_LOAD_TEST_B'];

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'pdf-editor-env-'));
    mkdirSync(join(root, 'configs'));
    mkdirSync(join(root, 'apps', 'api'), { recursive: true });
    writeFileSync(join(root, 'configs', '.env'), 'PDF_LOAD_TEST_A=from-file\nPDF_LOAD_TEST_B=from-file\n');
  });

  afterEach(() => {
    for (const key of keys) delete process.env[key];
    rmSync(root, { recursive: true, force: true });
  });

  it('loads the file from the repository root, the environment winning', () => {
    process.env.PDF_LOAD_TEST_B = 'from-shell';
    expect(loadEnvFile(root)).toBe(join(root, 'configs', '.env'));
    expect(process.env.PDF_LOAD_TEST_A).toBe('from-file');
    expect(process.env.PDF_LOAD_TEST_B).toBe('from-shell');
  });

  it('finds the same file from apps/api', () => {
    expect(loadEnvFile(join(root, 'apps', 'api'))).toBe(join(root, 'configs', '.env'));
  });

  it('loads nothing where there is no file', () => {
    expect(loadEnvFile(join(root, 'elsewhere', 'deeper', 'still'))).toBeUndefined();
    expect(process.env.PDF_LOAD_TEST_A).toBeUndefined();
  });
});
