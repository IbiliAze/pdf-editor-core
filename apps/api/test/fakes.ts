////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock, MailMessage, Mailer } from '../src/shared/ports';
////////////////////////////////////////////////////////////////////////////////////////??

/** A clock the test moves. It starts at a fixed instant, so every run sees the same times. */
export class FakeClock implements Clock {
  private current: number;

  constructor(start: Date = new Date('2026-12-01T09:00:00.000Z')) {
    this.current = start.getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  nowMs(): number {
    return this.current;
  }

  set(at: Date | string): void {
    this.current = new Date(at).getTime();
  }

  advance(ms: number): void {
    this.current += ms;
  }
}

/** Keeps every email instead of sending it. `fail` makes the next ones not arrive. */
export class FakeMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  private failure: Error | undefined;

  async send(message: MailMessage): Promise<void> {
    if (this.failure) throw this.failure;
    this.sent.push(message);
  }

  fail(failure: Error | undefined): void {
    this.failure = failure;
  }

  /** The emails to somebody, oldest first. */
  to(email: string): MailMessage[] {
    return this.sent.filter(message => message.to === email);
  }

  clear(): void {
    this.sent.length = 0;
    this.failure = undefined;
  }
}
