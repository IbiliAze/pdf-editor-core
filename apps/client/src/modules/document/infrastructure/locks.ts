/**
 * pdf-lib can neither read nor write a protected file, so a fork of it that can does both. It is large and most people
 * never need it, so it is a file of its own that is loaded by itself.
 *
 * That it could not be loaded is said as what it is. It must not pass for a wrong password, or for a file without one.
 */
export const loadLocks = async (): Promise<typeof import('@cantoo/pdf-lib')> => {
  try {
    return await import('@cantoo/pdf-lib');
  } catch {
    throw new Error('The part of the editor that handles passwords could not be loaded. Check your connection and try again.');
  }
};
