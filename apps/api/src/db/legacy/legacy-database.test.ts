////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createConnection } from 'mysql2/promise';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { withLegacyDatabase } from './legacy-database';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('mysql2/promise', () => ({ createConnection: vi.fn() }));

const query = vi.fn();
const end = vi.fn();
const env = { DB_HOST: 'db.test', DB_PORT: '3306', DB_NAME: 'old', DB_USERNAME: 'reader', DB_PASSWORD: 'x' };

describe('withLegacyDatabase', () => {
  beforeEach(() => {
    vi.mocked(createConnection).mockReset().mockResolvedValue({ query, end } as never);
    query.mockReset().mockResolvedValue([[{ id: 1 }], []]);
    end.mockReset();
  });

  it('asks everything inside one transaction that cannot write, with times in UTC, and closes the connection', async () => {
    await expect(withLegacyDatabase(env, legacy => legacy.rows('select id from users'))).resolves.toEqual([{ id: 1 }]);
    expect(query.mock.calls.map(([sql]) => sql as string)).toEqual([
      "set time_zone = '+00:00'",
      'set transaction isolation level repeatable read',
      'start transaction with consistent snapshot, read only',
      'select id from users',
    ]);
    expect(createConnection).toHaveBeenCalledWith(expect.objectContaining({ host: 'db.test', port: 3306, database: 'old', user: 'reader', dateStrings: true, timezone: 'Z' }));
    expect(end).toHaveBeenCalledOnce();
  });

  it('closes the connection when the work fails', async () => {
    await expect(withLegacyDatabase(env, () => Promise.reject(new Error('no')))).rejects.toThrow('no');
    expect(end).toHaveBeenCalledOnce();
  });

  it('names the settings that are missing, and none of the values', async () => {
    await expect(withLegacyDatabase({ ...env, DB_HOST: '', DB_PASSWORD: undefined }, vi.fn())).rejects.toThrow("The old database's settings are missing: DB_HOST, DB_PASSWORD");
    expect(createConnection).not.toHaveBeenCalled();
  });
});
