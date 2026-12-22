//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { hasTestDatabase } from './support/database';
////////////////////////////////////////////////////////////////////////////////////////??

/** The database suites skip themselves without TEST_DATABASE_URL. In CI that would be a silent pass, so it fails here. */
describe('preconditions', () => {
  it.runIf(Boolean(process.env.CI))('has a test database in CI', () => {
    expect(hasTestDatabase).toBe(true);
  });

  it.runIf(!process.env.CI)('says so when the database suites are skipped locally', () => {
    if (!hasTestDatabase) console.warn('TEST_DATABASE_URL is not set: the integration and e2e suites were skipped.');
    expect(typeof hasTestDatabase).toBe('boolean');
  });
});
