////////////////////////////////////////////////////////////////////////////////////??TEST
import { fileOf, installEngine } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { openSource, PasswordRequiredError } from './openSource';
import { unlockRestricted } from './unlock';
////////////////////////////////////////////////////////////////////////////////////////??

// The file is gone, as after a release, or the connection is.
vi.mock('@cantoo/pdf-lib', () => {
  throw new Error('Loading chunk 42 failed');
});
beforeEach(installEngine);

const LOCKED = new TextEncoder().encode('%PDF-1.7 trailer << /Encrypt 1 0 R >>');

it('says that a part of the editor is missing, and not that the password is wrong', async () => {
  const opening = openSource(fileOf(LOCKED), 'open sesame');
  await expect(opening).rejects.toThrow('The part of the editor that handles passwords could not be loaded.');
  await expect(opening).rejects.not.toBeInstanceOf(PasswordRequiredError);
});

it('does not take a restricted file for an open one, which would come out garbled', async () => {
  await expect(unlockRestricted(LOCKED.buffer as ArrayBuffer)).rejects.toThrow('could not be loaded');
});
