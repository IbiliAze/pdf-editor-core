////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Worker } from 'node:worker_threads';
//////////////////////////////////////////////////////////////////////////////////??SHARED
import { Slots } from '../../../shared/slots';
//////////////////////////////////////////////////////////////////////////////////??ERRORS
import { UnavailableError } from '../../../shared/errors';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { PasswordHasher } from '../application/ports/password-hasher.port';
////////////////////////////////////////////////////////////////////////////////////////??

/** About a quarter of a second a guess on this kind of server, which is what makes a stolen hash slow to try. */
export const BCRYPT_COST = 12;

/** The tests' cost: the lowest bcrypt takes, so a suite that signs in often stays fast. */
export const TEST_BCRYPT_COST = 4;

export const bcryptCostFor = (env: 'development' | 'test' | 'production'): number => (env === 'test' ? TEST_BCRYPT_COST : BCRYPT_COST);

/** Two processors at most are kept busy with passwords. Whoever signs in at the same time waits a quarter of a second. */
const PASSWORDS_AT_ONCE = 2;

const busy = (): UnavailableError => new UnavailableError('unavailable', 'Too many people are signing in at once. Try again in a moment.');

type Job = { readonly plain: string; readonly cost: number } | { readonly plain: string; readonly hashed: string };

/** In a string, because it has to start the same from `tsx`, from vitest and from the build. */
const THREAD = `
const { parentPort, workerData } = require('node:worker_threads');
const { compareSync, hashSync } = require(workerData.bcrypt);
const { plain, hashed, cost } = workerData;
const matches = () => {
  try {
    return compareSync(plain, hashed);
  } catch {
    // It fails for what is no hash, and no password matches that.
    return false;
  }
};
parentPort.postMessage(hashed === undefined ? hashSync(plain, cost) : matches());
`;

/**
 * bcrypt, on a thread of its own. The library is JavaScript, and its asynchronous half only cuts the work into pieces of
 * a tenth of a second on the caller's thread: thirty people signing in at once were seventeen seconds in which the API
 * answered nobody.
 */
export class BcryptPasswordHasher implements PasswordHasher {
  private readonly slots = new Slots(PASSWORDS_AT_ONCE, busy);

  constructor(private readonly cost: number = BCRYPT_COST) {}

  hash(plain: string): Promise<string> {
    return this.slots.run(() => inThread<string>({ plain, cost: this.cost }));
  }

  /** bcrypt reads the cost from the stored hash, so raising `BCRYPT_COST` later leaves old hashes working. */
  verify(plain: string, hashed: string): Promise<boolean> {
    return this.slots.run(() => inThread<boolean>({ plain, hashed }));
  }
}

const inThread = <T>(job: Job): Promise<T> =>
  new Promise((resolve, reject) => {
    const thread = new Worker(THREAD, { eval: true, env: {}, argv: [], execArgv: [], workerData: { bcrypt: require.resolve('bcryptjs'), ...job } });
    thread.once('message', resolve);
    thread.once('error', reject);
  });
