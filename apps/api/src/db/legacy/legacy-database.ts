////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createConnection, type RowDataPacket } from 'mysql2/promise';
////////////////////////////////////////////////////////////////////////////////////////??

/** The MySQL of 0.x, as far as the import needs it: something that answers a question. */
export interface LegacyDatabase {
  rows<T>(query: string): Promise<T[]>;
}

/** The variables 0.x read its database from. Production still has them. */
const NAMES = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USERNAME', 'DB_PASSWORD'] as const;

/**
 * Runs `work` against the old database inside one read-only transaction: it sees everything as it was at one moment, and
 * MySQL itself refuses a write. Times come back as 0.x kept them, text in UTC.
 */
export const withLegacyDatabase = async <T>(env: NodeJS.ProcessEnv, work: (legacy: LegacyDatabase) => Promise<T>): Promise<T> => {
  const missing = NAMES.filter(name => !env[name]);
  if (missing.length) throw new Error(`The old database's settings are missing: ${missing.join(', ')}`);
  const connection = await createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    database: env.DB_NAME,
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    connectTimeout: 10_000,
    dateStrings: true,
    timezone: 'Z',
  });
  try {
    await connection.query("set time_zone = '+00:00'");
    await connection.query('set transaction isolation level repeatable read');
    await connection.query('start transaction with consistent snapshot, read only');
    return await work({ rows: async <Row>(query: string) => (await connection.query<RowDataPacket[]>(query))[0] as Row[] });
  } finally {
    await connection.end();
  }
};
