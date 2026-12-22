/**
 * Wall-clock time, as a port. The limits, sessions and the links in emails are all compared against it, so a
 * test moves a fake instead of sleeping. Never a database default for a time the app later compares.
 */
export interface Clock {
  now(): Date;
  nowMs(): number;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }

  nowMs(): number {
    return Date.now();
  }
}
