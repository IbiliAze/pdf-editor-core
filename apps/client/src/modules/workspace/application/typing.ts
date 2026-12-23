////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { registry } from './registry';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is being typed beside the pages and is not finished, by the name of the context that it is in. Plain data, so that it can be kept. */
export type Typed = Readonly<Record<string, unknown>>;

export const typedNow = (): Typed | null => {
  const typed = registry().typing.flatMap(({ name, now }) => {
    const mine = now();
    return mine === null ? [] : [[name, mine] as const];
  });
  return typed.length ? Object.fromEntries(typed) : null;
};

export const isSameTyped = (a: Typed | null, b: Typed | null): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Is told each time that it changes. */
export const onTyped = (hear: () => void): (() => void) => {
  const stops = registry().typing.map(({ onChange }) => onChange(hear));
  return () => {
    for (const stop of stops) stop();
  };
};

/** Goes on with what was being typed when the document was open before. Whatever was kept of it may be damaged. */
export const takeBackTyped = async (kept: unknown): Promise<void> => {
  const typed = new Map(Object.entries(kept ?? {}));
  await Promise.all(registry().typing.map(({ name, takeBack }) => typed.has(name) && takeBack(typed.get(name))));
};
