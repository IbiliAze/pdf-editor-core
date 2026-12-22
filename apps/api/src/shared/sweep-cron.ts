////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Logger, type BeforeApplicationShutdown } from '@nestjs/common';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { faultTrace } from './logging/redaction';
////////////////////////////////////////////////////////////////////////////////////////??

/** How often a sweep runs unless its cron says otherwise: nothing waits on one. */
export const SWEEP_EVERY_MS = 60 * 60_000;

/** What a sweep's cron runs: a use case that deletes old rows and answers how many went. */
export interface Sweep {
  execute(): Promise<number>;
}

/** What tells one sweep's cron from another's: its log name, its two log lines and how often it runs. */
export interface SweepCronOptions {
  readonly loggerName: string;
  /** The line for a sweep that deleted `deleted` rows (more than none). Counts only. */
  readonly deletedLine: (deleted: number) => string;
  /** The start of the line for a sweep that failed; the error's redacted trace follows it. */
  readonly failedLine: string;
  readonly everyMs?: number;
}

/**
 * The clock of a sweep: the timer, `start`, `tick` and shutdown that every context's sweep shares, over a use case each
 * gives its subclass. `main.ts` starts it in the API process; the CLI and the e2e suites boot the same modules and never
 * tick. The first tick comes with the start, so what expired while the API was down does not wait. A tick still running
 * when the next is due is not doubled, and shutdown waits for it. It logs how many went, only when some did; a failed
 * tick logs one line (the error's trace, with a failed query's values dropped) and the next tick runs.
 */
export abstract class SweepCron implements BeforeApplicationShutdown {
  private readonly logger: Logger;
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | undefined;

  protected constructor(
    private readonly sweep: Sweep,
    private readonly options: SweepCronOptions,
  ) {
    this.logger = new Logger(options.loggerName);
  }

  /** Starts ticking. False when it already ticks. */
  start(): boolean {
    if (this.timer) return false;
    this.timer = setInterval(() => void this.tick(), this.options.everyMs ?? SWEEP_EVERY_MS);
    this.timer.unref();
    void this.tick();
    return true;
  }

  /** One sweep, unless one is running: then that one. */
  tick(): Promise<void> {
    this.running ??= this.turn().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  async beforeApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    this.timer = undefined;
    await this.running;
  }

  private async turn(): Promise<void> {
    try {
      const deleted = await this.sweep.execute();
      if (deleted > 0) this.logger.log(this.options.deletedLine(deleted));
    } catch (error) {
      this.logger.error(`${this.options.failedLine}: ${faultTrace(error)}`);
    }
  }
}
