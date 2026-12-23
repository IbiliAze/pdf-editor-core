// The staging copy's example accounts (deploy/staging/up.sh), made through the API as anybody makes them: one that has
// confirmed its address and downloaded, another that has confirmed, and one that has not. It calls the app and not nginx,
// from a sealed network, so it says who each visitor is, from the addresses that are kept for documentation.
//
// Environment: secrets.env. A failure is the step and what the answer said, never a value.
const { env } = process;
const API = 'http://pdf-editor-core:5000';
const MAIL = 'http://mailpit:8025';

const call = async (step, visitor, path, body, cookie) => {
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': visitor, ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${step}: ${res.status} ${await res.text()}`);
  return res.headers.getSetCookie()[0]?.split(';')[0];
};

/** The token of the link that an address was sent, in thirty seconds. */
const tokenOf = async email => {
  for (let tries = 0; tries < 60; tries += 1) {
    const { messages } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    for (const { ID } of messages) {
      const { Text } = await (await fetch(`${MAIL}/api/v1/message/${ID}`)).json();
      const token = /\/app\/verify\?token=([\w-]+)/.exec(Text)?.[1];
      if (token) return token;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('No email with a link came in thirty seconds');
};

const signUp = async (name, visitor, confirmed) => {
  const [email, password] = [env[`STAGING_${name}_EMAIL`], env[`STAGING_${name}_PASSWORD`]];
  await call(`Signing up ${name}`, visitor, '/api/auth/signup', { email, password });
  const token = await tokenOf(email);
  return confirmed ? call(`Confirming ${name}`, visitor, '/api/auth/verify', { token }) : undefined;
};

try {
  const session = await signUp('USER', '203.0.113.1', true);
  for (const [filename, pageCount, byteSize] of [['agreement.pdf', 12, 482_113], ['invoice 0042.pdf', 1, 38_220], ['plans.pdf', 48, 9_310_004]]) {
    await call('Recording a download', '203.0.113.1', '/api/downloads', { filename, pageCount, byteSize }, session);
  }
  await signUp('OTHER', '203.0.113.2', true);
  await signUp('UNCONFIRMED', '203.0.113.3', false);
  // The welcome emails are sent after the answer. Then an empty mailbox, so that a suite finds only its own.
  await new Promise(resolve => setTimeout(resolve, 2_000));
  // nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request -- the copy's own Mailpit, on a network with no way out
  await fetch(`${MAIL}/api/v1/messages`, { method: 'DELETE' });
} catch (error) {
  console.error(`fixtures: ${error.message}${error.cause ? ` (${error.cause.code ?? error.cause.message})` : ''}`);
  process.exit(1);
}
