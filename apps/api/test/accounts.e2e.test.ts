////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EMAIL_AGAIN_MINUTES, RESET_LINK_MINUTES, SESSION_COOKIE, SESSION_DAYS, VERIFY_LINK_HOURS } from '@pdf-editor/contracts';
import { Logger } from '@nestjs/common';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { PASSWORD, askForAccount, call, lastToken, personWith, signUp, type Answer } from './support/accounts';
import { createTestApp, type TestApp } from './support/app';
import { closeTestPool, ensureMigrated, hasTestDatabase, testPool, truncateAll } from './support/database';
//////////////////////////////////////////////////////////////////////////////////??ERRORS
import { UnavailableError } from '../src/shared/errors';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { PASSWORD_HASHER } from '../src/modules/identity/identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { PasswordHasher } from '../src/modules/identity/application/ports/password-hasher.port';
////////////////////////////////////////////////////////////////////////////////////////??

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ADA = 'ada@example.test';
const BOB = 'bob@example.test';

describe.skipIf(!hasTestDatabase)('accounts and sessions', () => {
  let t: TestApp;
  beforeAll(async () => {
    await ensureMigrated();
    t = await createTestApp();
  });
  beforeEach(async () => {
    await truncateAll();
    t.mailer.clear();
    t.clock.set('2026-12-01T09:00:00Z');
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await t?.close();
    await closeTestPool();
  });

  const signIn = async (email: string, password: string): Promise<Answer> => {
    const answer = await call(t, 'signIn', { body: { email, password } });
    await t.settled();
    return answer;
  };
  const verify = (token: string) => call(t, 'verifyEmail', { body: { token } });
  const reset = (token: string, password: string) => call(t, 'resetPassword', { body: { token, password } });
  const forgot = async (email: string): Promise<Answer> => {
    const answer = await call(t, 'forgotPassword', { body: { email } });
    await t.settled();
    return answer;
  };
  const resend = async (email: string): Promise<Answer> => {
    const answer = await call(t, 'resendVerification', { body: { email } });
    await t.settled();
    return answer;
  };
  const subjects = (email: string): string[] => t.mailer.to(email).map(({ subject }) => subject);
  /** What a stranger sees of an answer: everything but when it was given. */
  const seen = ({ status, body, headers, cookie }: Answer) => ({ status, body, cookie, headers: Object.fromEntries(Object.entries(headers).filter(([name]) => name !== 'date')) });

  const CONFIRM = 'Confirm your Eight Mile PDF account';
  const WELCOME = 'Your Eight Mile PDF account is ready';
  const REGISTERED = 'Your Eight Mile PDF account';
  const RESET = 'Reset your Eight Mile PDF password';

  describe('signing up', () => {
    it('sends a link, and the link signs its reader in and says so once', async () => {
      expect(await askForAccount(t, ` ${ADA.toUpperCase()} `)).toMatchObject({ status: 201, body: { ok: true }, cookie: undefined });
      expect(subjects(ADA)).toEqual([CONFIRM]);
      const opened = await verify(lastToken(t, ADA));
      await t.settled();
      expect(opened).toMatchObject({ status: 200, body: { ok: true, user: { email: ADA, verified: true, createdAt: '2026-12-01 09:00:00', marketingOptIn: false } } });
      expect(subjects(ADA)).toEqual([CONFIRM, WELCOME]);
      expect((await personWith(t, ADA, opened.cookie!).as('getAccount')).body).toEqual({ user: { email: ADA, verified: true, createdAt: '2026-12-01 09:00:00', marketingOptIn: false } });
    });

    it('keeps neither the password, nor the token of a link or a session', async () => {
      await askForAccount(t, ADA);
      const token = lastToken(t, ADA);
      const { rows: links } = await testPool().query('select token_hash from email_tokens');
      expect(links).toEqual([{ token_hash: expect.stringMatching(/^[0-9a-f]{64}$/) }]);
      const { cookie } = await verify(token);
      const { rows } = await testPool().query('select u.password_hash, s.token_hash from users u join sessions s on s.user_id = u.id');
      expect(rows).toEqual([{ password_hash: expect.stringMatching(/^\$2[aby]\$/), token_hash: expect.stringMatching(/^[0-9a-f]{64}$/) }]);
      expect(JSON.stringify([rows, links])).not.toContain(cookie!.split('=')[1]);
      expect(JSON.stringify([rows, links])).not.toContain(token);
    });

    it('makes one account of two sign-ups at the same moment', async () => {
      const answers = await Promise.all([1, 2, 3].map(() => call(t, 'signUp', { body: { email: ADA, password: PASSWORD } })));
      await t.settled();
      expect(answers.map(({ status }) => status)).toEqual([201, 201, 201]);
      expect((await testPool().query('select 1 from users')).rowCount).toBe(1);
      expect(subjects(ADA).sort()).toEqual([CONFIRM, REGISTERED].sort());
    });

    it('answers though the email cannot be sent, and logs that without the address', async () => {
      const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      t.mailer.fail(new Error(`550 5.1.1 <${ADA}>: Recipient address rejected`));
      expect(await askForAccount(t, ADA)).toMatchObject({ status: 201 });
      expect(logged).toHaveBeenCalledOnce();
      expect(String(logged.mock.calls[0]?.[0])).toMatch(/^Sending the "verify" email failed: Error: 550 5\.1\.1 <\[redacted\]>/);
      logged.mockRestore();
    });
  });

  describe('nobody is told whether an address has an account', () => {
    /** One address nobody has, one that is waiting for its link, and one that is confirmed. */
    const three = async (): Promise<string[]> => {
      await askForAccount(t, 'waiting@example.test');
      await signUp(t, ADA);
      t.clock.advance(EMAIL_AGAIN_MINUTES * MINUTE);
      t.mailer.clear();
      return ['nobody@example.test', 'waiting@example.test', ADA];
    };
    const allAlike = async (ask: (email: string) => Promise<Answer>): Promise<void> => {
      const answers = [];
      for (const email of await three()) answers.push(seen(await ask(email)));
      expect(answers[1]).toEqual(answers[0]);
      expect(answers[2]).toEqual(answers[0]);
    };

    it('by signing up: one with an account is emailed instead', async () => {
      await allAlike(email => askForAccount(t, email));
      expect([subjects('nobody@example.test'), subjects('waiting@example.test'), subjects(ADA)]).toEqual([[CONFIRM], [REGISTERED], [REGISTERED]]);
    });

    it('by a wrong password', async () => {
      await allAlike(email => signIn(email, 'not the password'));
      expect(t.mailer.sent).toEqual([]);
    });

    it('by signing up with a password of their own and then signing in with it', async () => {
      const [free, , taken] = await three();
      const answers = [];
      for (const email of [free!, taken!]) {
        await call(t, 'signUp', { body: { email, password: 'the password of a stranger' } });
        // Often enough to be refused for it: an account that is waiting for its link is counted as a wrong password is.
        const tries = [];
        for (let n = 1; n <= 11; n += 1) tries.push(seen(await signIn(email, 'the password of a stranger')));
        answers.push(tries);
      }
      expect(answers[1]).toEqual(answers[0]);
      expect(answers[0]!.map(({ status }) => status)).toEqual([...Array<number>(10).fill(401), 429]);
    });

    it('by forgetting a password', async () => {
      await allAlike(forgot);
      expect([subjects('nobody@example.test'), subjects('waiting@example.test'), subjects(ADA)]).toEqual([[], [RESET], [RESET]]);
    });

    it('by asking for a link again, signed in as somebody else or not', async () => {
      await allAlike(resend);
      expect([subjects('nobody@example.test'), subjects('waiting@example.test'), subjects(ADA)]).toEqual([[], [CONFIRM], []]);
      const bob = await signUp(t, BOB);
      expect((await bob.as('resendVerification', { body: { email: ADA } })).body).toEqual({ ok: true });
    });

    it('by how much work is done before the answer: a password is always hashed or compared, and no email is waited for', async () => {
      const hasher = t.app.get<PasswordHasher>(PASSWORD_HASHER);
      const [hash, compare] = [vi.spyOn(hasher, 'hash'), vi.spyOn(hasher, 'verify')];
      const [free, waiting, taken] = await three();
      hash.mockClear();
      for (const email of [free!, waiting!, taken!]) await call(t, 'signUp', { body: { email, password: PASSWORD } });
      expect(hash).toHaveBeenCalledTimes(3);
      for (const email of ['nobody-else@example.test', waiting!, taken!]) await call(t, 'signIn', { body: { email, password: 'guess' } });
      expect(compare.mock.calls).toEqual([1, 2, 3].map(() => ['guess', expect.stringMatching(/^\$2[aby]\$\d\d\$.{53}$/)]));
      hash.mockRestore();
      compare.mockRestore();

      // A mail server that never answers holds up no answer.
      await t.settled();
      const send = vi.spyOn(t.mailer, 'send');
      let arrive = (): void => undefined;
      send.mockImplementation(() => new Promise<void>(resolve => (arrive = resolve)));
      t.clock.advance(EMAIL_AGAIN_MINUTES * MINUTE);
      expect((await call(t, 'signUp', { body: { email: 'new@example.test', password: PASSWORD } })).status).toBe(201);
      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      arrive();
      await t.settled();
      send.mockRestore();
    });
  });

  describe('the links in emails', () => {
    it('work once, for as long as the email says', async () => {
      await askForAccount(t, ADA);
      const token = lastToken(t, ADA);
      t.clock.advance(VERIFY_LINK_HOURS * HOUR - 1);
      expect((await verify(token)).status).toBe(200);
      expect(await verify(token)).toMatchObject({ status: 400, body: { error: 'bad_token' }, cookie: undefined });

      await askForAccount(t, BOB);
      t.clock.advance(VERIFY_LINK_HOURS * HOUR);
      expect(await verify(lastToken(t, BOB))).toMatchObject({ status: 400, body: { error: 'bad_token' } });
    });

    it('stop working when a newer one is sent, and do only what they are for', async () => {
      await askForAccount(t, ADA);
      const older = lastToken(t, ADA);
      t.clock.advance(EMAIL_AGAIN_MINUTES * MINUTE);
      await resend(ADA);
      const newer = lastToken(t, ADA);
      expect(newer).not.toBe(older);
      expect((await verify(older)).status).toBe(400);
      expect((await reset(newer, 'a brand new password')).status).toBe(400);
      expect((await verify(newer)).status).toBe(200);
    });

    it('are sent again at once to somebody who has none that works: the email did not leave, or its link was used', async () => {
      await signUp(t, ADA);
      const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      t.mailer.fail(new Error('421 try again later'));
      await forgot(ADA);
      await askForAccount(t, ADA);
      logged.mockRestore();
      t.mailer.clear();
      await askForAccount(t, ADA);
      await forgot(ADA);
      expect(subjects(ADA)).toEqual([REGISTERED, RESET]);
      expect((await reset(lastToken(t, ADA), 'a brand new pasword')).status).toBe(200);
      await forgot(ADA);
      expect(subjects(ADA)).toEqual([REGISTERED, RESET, RESET]);
      expect((await reset(lastToken(t, ADA), 'a brand new password')).status).toBe(200);
    });

    it('are not ended by a stranger who types the address into the form for a new account', async () => {
      await signUp(t, ADA);
      await forgot(ADA);
      const token = lastToken(t, ADA);
      t.clock.advance(EMAIL_AGAIN_MINUTES * MINUTE);
      await askForAccount(t, ADA, { password: 'the password of a stranger' });
      expect(subjects(ADA)).toEqual([CONFIRM, WELCOME, RESET]);
      expect((await reset(token, 'a brand new password')).status).toBe(200);
      // With no link of hers open, she is told again that she has an account.
      await askForAccount(t, ADA);
      expect(subjects(ADA).at(-1)).toBe(REGISTERED);
    });

    it('sign one of two in, when both are opened at once', async () => {
      await askForAccount(t, ADA);
      const token = lastToken(t, ADA);
      const answers = await Promise.all([1, 2, 3, 4].map(() => verify(token)));
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 400, 400, 400]);
    });

    it('are not sent again within two minutes, whoever asks and however', async () => {
      await askForAccount(t, ADA);
      const token = lastToken(t, ADA);
      await resend(ADA);
      await signIn(ADA, PASSWORD);
      t.clock.advance(EMAIL_AGAIN_MINUTES * MINUTE - 1);
      await Promise.all([1, 2, 3].map(() => resend(ADA)));
      expect(subjects(ADA)).toEqual([CONFIRM]);
      t.clock.advance(1);
      await resend(ADA);
      expect(subjects(ADA)).toEqual([CONFIRM, CONFIRM]);
      expect(lastToken(t, ADA)).not.toBe(token);
    });
  });

  describe('signing in', () => {
    it('starts a session beside the others, however the address is written', async () => {
      const person = await signUp(t, ADA);
      const answer = await signIn('Ada@Example.test', PASSWORD);
      expect(answer).toMatchObject({ status: 200, body: { ok: true, user: { email: ADA, verified: true } } });
      expect(answer.cookie).not.toBe(person.cookie);
      expect((await person.as('getAccount')).status).toBe(200);
    });

    it('sends the link again to somebody with the right password who never opened it, and refuses them', async () => {
      await askForAccount(t, ADA);
      t.clock.advance(EMAIL_AGAIN_MINUTES * MINUTE);
      await signIn(ADA, 'not the password');
      expect(subjects(ADA)).toEqual([CONFIRM]);
      expect(await signIn(ADA, PASSWORD)).toMatchObject({ status: 401, body: { error: 'bad_credentials', message: expect.stringContaining('open the link we emailed you') }, cookie: undefined });
      expect(subjects(ADA)).toEqual([CONFIRM, CONFIRM]);
    });

    it('refuses the eleventh guess at an account unread, right or wrong, until the window ends', async () => {
      await signUp(t, ADA);
      for (let n = 1; n <= 10; n += 1) expect((await signIn(ADA, `guess ${n}`)).status).toBe(401);
      t.clock.advance(5 * MINUTE);
      expect(await signIn(ADA, PASSWORD)).toMatchObject({ status: 429, body: { error: 'rate_limited', retryAfterSeconds: 600 }, headers: { 'retry-after': '600' } });
      t.clock.advance(10 * MINUTE);
      expect((await signIn(ADA, PASSWORD)).status).toBe(200);
      expect((await testPool().query<{ key: string }>('select key from attempt_counters')).rows.some(({ key }) => key.includes('@'))).toBe(false);
    });

    it('compares ten guesses and no more, however many come at once', async () => {
      await signUp(t, ADA);
      const answers = await Promise.all(Array.from({ length: 25 }, (_, n) => call(t, 'signIn', { body: { email: ADA, password: `guess ${n}` } })));
      expect(answers.filter(({ status }) => status === 401)).toHaveLength(10);
      expect(answers.filter(({ status }) => status === 429)).toHaveLength(15);
    });

    it('counts no guess that was never compared, because the server was busy', async () => {
      await signUp(t, ADA);
      const compare = vi.spyOn(t.app.get<PasswordHasher>(PASSWORD_HASHER), 'verify').mockRejectedValue(new UnavailableError('unavailable', 'Try again in a moment.'));
      for (let n = 1; n <= 11; n += 1) expect((await signIn(ADA, PASSWORD)).status).toBe(503);
      compare.mockRestore();
      expect((await signIn(ADA, PASSWORD)).status).toBe(200);
    });

    it("forgets an account's wrong ones once its right one comes", async () => {
      await signUp(t, ADA);
      for (let round = 1; round <= 2; round += 1) {
        for (let n = 1; n <= 9; n += 1) await signIn(ADA, 'guess');
        expect((await signIn(ADA, PASSWORD)).status).toBe(200);
      }
    });
  });

  describe('a session', () => {
    it('is a cookie that no script reads, that no other site posts with, and that travels over https alone', async () => {
      await askForAccount(t, ADA);
      const answer = await t.app.inject({ method: 'POST', url: '/api/auth/verify', payload: { token: lastToken(t, ADA) } });
      expect(answer.cookies).toEqual([{ name: SESSION_COOKIE, value: expect.stringMatching(/^[\w-]{43}$/), path: '/', httpOnly: true, secure: true, sameSite: 'Lax', maxAge: SESSION_DAYS * 24 * 60 * 60 }]);
    });

    it('ends after its days, used or not', async () => {
      const person = await signUp(t, ADA);
      t.clock.advance(SESSION_DAYS * DAY - 1);
      expect((await person.as('getAccount')).status).toBe(200);
      t.clock.advance(1);
      expect((await person.as('getAccount')).status).toBe(401);
    });

    it('ends at signing out, on the server and in the browser, and no other with it; doing so twice is no mistake', async () => {
      const person = await signUp(t, ADA);
      const other = await signIn(ADA, PASSWORD);
      expect(await person.as('signOut')).toMatchObject({ status: 200, body: { ok: true }, cookie: '' });
      expect((await person.as('getAccount')).status).toBe(401);
      expect((await personWith(t, ADA, other.cookie!).as('getAccount')).status).toBe(200);
      expect(await person.as('signOut')).toMatchObject({ status: 200, cookie: '' });
      expect(await call(t, 'signOut')).toMatchObject({ status: 200, cookie: '' });
    });

    /** 0.x signed people in before they had confirmed. Those sessions came over with their accounts. */
    it('from before 1.0.0 still works for somebody who never opened the link, and may ask for it again', async () => {
      const person = await signUp(t, ADA);
      await testPool().query('update users set verified_at = null');
      expect(await person.as('getAccount')).toMatchObject({ status: 200, body: { user: { verified: false } } });
      expect(await person.as('recordDownload', { body: { filename: 'a.pdf' } })).toMatchObject({ status: 403, body: { error: 'unverified' } });
      expect((await person.as('listDownloads')).status).toBe(200);
      t.clock.advance(EMAIL_AGAIN_MINUTES * MINUTE);
      expect((await person.as('resendVerification')).body).toEqual({ ok: true });
      await t.settled();
      await verify(lastToken(t, ADA));
      expect((await person.as('getAccount')).body).toMatchObject({ user: { verified: true } });
      expect((await person.as('resendVerification')).body).toEqual({ ok: true, alreadyVerified: true });
    });

    it('is asked for by somebody who wants a link again and does not say for whom', async () => {
      expect(await call(t, 'resendVerification')).toMatchObject({ status: 401, body: { error: 'unauthenticated' } });
    });
  });

  describe('a new password', () => {
    it('is set by the link, signs its reader in, and ends every other session and link', async () => {
      const person = await signUp(t, ADA);
      await askForAccount(t, ADA);
      const registered = lastToken(t, ADA);
      await forgot(ADA);
      const token = lastToken(t, ADA);
      expect((await reset(registered, 'a brand new password')).status).toBe(400);
      t.clock.advance(RESET_LINK_MINUTES * MINUTE - 1);
      const answer = await reset(token, 'a brand new password');
      expect(answer).toMatchObject({ status: 200, body: { ok: true, user: { email: ADA, verified: true } } });
      expect((await personWith(t, ADA, answer.cookie!).as('getAccount')).status).toBe(200);
      expect((await person.as('getAccount')).status).toBe(401);
      expect((await signIn(ADA, PASSWORD)).status).toBe(401);
      expect((await signIn(ADA, 'a brand new password')).status).toBe(200);
      expect(await reset(token, 'another password')).toMatchObject({ status: 400, body: { error: 'bad_token' } });
    });

    it('shuts out whoever was signing in, or deleting the account, with the old one at that moment', async () => {
      const person = await signUp(t, ADA);
      const hasher = t.app.get<PasswordHasher>(PASSWORD_HASHER);
      const verifyPassword = hasher.verify.bind(hasher);
      /** The old password is compared, and is right; and then the new one is set before the answer is known. */
      const meanwhile = async (password: string, ask: () => Promise<Answer>): Promise<Answer> => {
        await forgot(ADA);
        const compare = vi.spyOn(hasher, 'verify').mockImplementationOnce(async (given, hash) => {
          const isRight = await verifyPassword(given, hash);
          expect((await reset(lastToken(t, ADA), password)).status).toBe(200);
          return isRight;
        });
        const answer = await ask();
        compare.mockRestore();
        return answer;
      };
      expect(await meanwhile('the second password', () => person.as('deleteAccount', { body: { password: PASSWORD } }))).toMatchObject({ status: 401, cookie: undefined });
      expect(await meanwhile('the third password', () => signIn(ADA, 'the second password'))).toMatchObject({ status: 401, body: { error: 'bad_credentials' }, cookie: undefined });
      // The reset's own session, and no other.
      expect((await testPool().query('select 1 from sessions')).rowCount).toBe(1);
    });

    it('is set by one of two that use the link at once', async () => {
      await signUp(t, ADA);
      await forgot(ADA);
      const token = lastToken(t, ADA);
      const answers = await Promise.all(['the first password', 'the second password'].map(password => reset(token, password)));
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 400]);
    });

    it('confirms the address, because its owner read the email, and shuts out whoever signed up with it before them', async () => {
      await askForAccount(t, ADA, { password: 'the password of a stranger' });
      const strangers = lastToken(t, ADA);
      await askForAccount(t, ADA);
      const answer = await reset(lastToken(t, ADA), 'the password of the owner');
      expect(answer.body).toMatchObject({ user: { verified: true } });
      expect((await verify(strangers)).status).toBe(400);
      expect((await signIn(ADA, 'the password of a stranger')).status).toBe(401);
    });

    it('ends the wait of somebody who guessed too often', async () => {
      await signUp(t, ADA);
      for (let n = 1; n <= 11; n += 1) await signIn(ADA, 'guess');
      expect((await signIn(ADA, PASSWORD)).status).toBe(429);
      await forgot(ADA);
      await reset(lastToken(t, ADA), 'a brand new password');
      expect((await signIn(ADA, 'a brand new password')).status).toBe(200);
    });

    it('is not hashed for a link that is made up', async () => {
      const hash = vi.spyOn(t.app.get<PasswordHasher>(PASSWORD_HASHER), 'hash');
      expect((await reset('x'.repeat(43), 'a brand new password')).status).toBe(400);
      expect(hash).not.toHaveBeenCalled();
      hash.mockRestore();
    });
  });

  it('keeps yes and no to news, as often as somebody changes their mind', async () => {
    const person = await signUp(t, ADA, { marketingOptIn: true, source: 'utm_source=test' });
    expect((await person.as('getAccount')).body).toMatchObject({ user: { marketingOptIn: true } });
    expect(await person.as('putPreferences', { body: { marketingOptIn: false } })).toMatchObject({ status: 200, body: { ok: true, user: { marketingOptIn: false } } });
    expect((await testPool().query('select opted_in_at, signup_source from lead_profiles')).rows).toEqual([{ opted_in_at: null, signup_source: 'utm_source=test' }]);
    expect((await person.as('putPreferences', { body: { marketingOptIn: true } })).body).toMatchObject({ user: { marketingOptIn: true } });
    // Nobody signs somebody else up for news by typing their address.
    await person.as('putPreferences', { body: { marketingOptIn: false } });
    await askForAccount(t, ADA, { marketingOptIn: true });
    expect((await person.as('getAccount')).body).toMatchObject({ user: { marketingOptIn: false } });
  });
});
