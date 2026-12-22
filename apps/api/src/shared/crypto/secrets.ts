////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createHash, randomBytes } from 'node:crypto';
////////////////////////////////////////////////////////////////////////////////////////??

/** A random, URL-safe string made of `bytes` random bytes: a session's token, or the one in an email's link. */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');

/**
 * Hex SHA-256, which is how both are stored, so that a copy of the database signs nobody in. They are 256 bits of
 * randomness with nothing to guess, so a slow password hash would only make every request slower.
 */
export const sha256Hex = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');
