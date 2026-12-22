/**
 * Work a request started and does not wait for, kept until it settles: an email on its way. The database's pool
 * closes only once none is left (`PoolCloser`), so what a request leaves behind while the server drains at a stop still
 * finds the pool open. A failure is the caller's to handle and log: this only waits for the work to settle.
 */
export interface WorkStillGoing {
  /** Keeps `work` among what is going until it settles. */
  track(work: Promise<unknown>): void;
  /** Resolves once nothing is going: what was tracked, and what is tracked while it waits, has settled. */
  settled(): Promise<void>;
}

/** The work still going in this one process. */
export class InProcessWorkStillGoing implements WorkStillGoing {
  private readonly going = new Set<Promise<unknown>>();

  track(work: Promise<unknown>): void {
    // Settles whether the work succeeded or failed: a rejection passed on here would have nobody to hear it, and Node ends
    // the process for one of those.
    const done = (): void => void this.going.delete(going);
    const going: Promise<unknown> = work.then(done, done);
    this.going.add(going);
  }

  async settled(): Promise<void> {
    while (this.going.size > 0) await Promise.all(this.going);
  }
}
