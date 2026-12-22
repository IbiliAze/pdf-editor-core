////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { runMigrations } from './run-migrations';
////////////////////////////////////////////////////////////////////////////////////////??

/** Nothing listens on port 1, so every connection is refused at once: a database that is down. */
const UNREACHABLE = 'postgres://nobody:nothing@127.0.0.1:1/none';

describe('runMigrations', () => {
  let folder: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'pdf-editor-migrations-'));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('does nothing, and connects to nothing, when there are no migrations', async () => {
    await expect(runMigrations(UNREACHABLE, folder)).resolves.toBeUndefined();
  });

  it('tries a refused connection again, saying so each time, then gives up', async () => {
    writeFileSync(join(folder, '0000_init.sql'), 'select 1;');
    const log = vi.fn();

    await expect(runMigrations(UNREACHABLE, folder, { forMs: 200, firstDelayMs: 20, maxDelayMs: 40, log })).rejects.toThrow();

    expect(log.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(log.mock.calls[0]?.[0]).toMatch(/^Migrations: try 1 failed: .*ECONNREFUSED.*Trying again in 20 ms\.$/);
    expect(log.mock.calls[1]?.[0]).toMatch(/Trying again in 40 ms\.$/);
  });

  it('fails at once on a failure that waiting would not fix', async () => {
    writeFileSync(join(folder, '0000_init.sql'), 'select 1;');
    const log = vi.fn();

    // An address that cannot be parsed: no amount of waiting makes it work.
    await expect(runMigrations('postgres://localhost:notaport/none', folder, { forMs: 5_000, firstDelayMs: 10, log })).rejects.toThrow();

    expect(log).not.toHaveBeenCalled();
  });
});
