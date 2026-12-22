////////////////////////////////////////////////////////////////////////////////////?INFRA
import { BCRYPT_COST, BcryptPasswordHasher, TEST_BCRYPT_COST, bcryptCostFor } from './bcrypt-password-hasher';
////////////////////////////////////////////////////////////////////////////////////////??

describe('BcryptPasswordHasher', () => {
  const hasher = new BcryptPasswordHasher(TEST_BCRYPT_COST);

  it('verifies the password it hashed, and no other', async () => {
    const hashed = await hasher.hash('correct horse battery staple');
    expect(hashed).not.toContain('correct horse');
    await expect(hasher.verify('correct horse battery staple', hashed)).resolves.toBe(true);
    await expect(hasher.verify('correct horse battery stapler', hashed)).resolves.toBe(false);
  });

  it('answers false for a malformed hash instead of throwing', async () => {
    await expect(hasher.verify('anything', 'not a bcrypt hash')).resolves.toBe(false);
    // Shaped like one, but with a cost bcrypt refuses to read: the library throws, and the answer is still no.
    await expect(hasher.verify('anything', `$2b$99$${'a'.repeat(53)}`)).resolves.toBe(false);
  });

  it('fails, and does not call the password wrong, when it could not be hashed at all', async () => {
    await expect(hasher.hash(undefined as never)).rejects.toBeInstanceOf(Error);
  });

  it('leaves the API free to answer everybody else meanwhile', async () => {
    const before = performance.eventLoopUtilization();
    await Promise.all(Array.from({ length: 6 }, () => new BcryptPasswordHasher(10).hash('correct horse battery staple')));
    expect(performance.eventLoopUtilization(before).utilization).toBeLessThan(0.6);
  });

  it('hashes slowly everywhere but in the tests', () => {
    expect(bcryptCostFor('production')).toBe(BCRYPT_COST);
    expect(bcryptCostFor('development')).toBe(BCRYPT_COST);
    expect(bcryptCostFor('test')).toBe(TEST_BCRYPT_COST);
  });
});
