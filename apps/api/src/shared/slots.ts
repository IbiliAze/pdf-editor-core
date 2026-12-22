/** How long a call waits for its turn before it is refused. */
export const QUEUE_TIMEOUT_MS = 20_000;

interface Waiting {
  readonly weight: number;
  grant(): void;
}

/**
 * Room for so much work at once and no more: the rest waits its turn, and what waits too long is refused, never left
 * hanging. A piece of work takes one place, or as many as its weight says; one heavier than all the room there is runs
 * alone. Strictly in the order they came, so that something heavy is not passed over for ever by what is light.
 */
export class Slots {
  private taken = 0;
  private active = 0;
  private readonly waiting: Waiting[] = [];

  constructor(
    readonly size: number,
    private readonly busy: () => Error,
  ) {}

  stats(): { readonly active: number; readonly queued: number; readonly concurrency: number } {
    return { active: this.active, queued: this.waiting.length, concurrency: this.size };
  }

  /** Runs `work` in a place of its own, which it gives back however it ends. */
  async run<T>(work: () => Promise<T>, weight = 1): Promise<T> {
    const places = Math.min(weight, this.size);
    await this.take(places);
    try {
      return await work();
    } finally {
      this.taken -= places;
      this.active -= 1;
      this.admit();
    }
  }

  private take(weight: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.splice(this.waiting.indexOf(turn), 1);
        reject(this.busy());
        // Whoever stood behind it may fit where it did not.
        this.admit();
      }, QUEUE_TIMEOUT_MS);
      const turn: Waiting = {
        weight,
        grant: () => {
          clearTimeout(timer);
          resolve();
        },
      };
      this.waiting.push(turn);
      this.admit();
    });
  }

  private admit(): void {
    for (let next = this.waiting[0]; next && this.taken + next.weight <= this.size; next = this.waiting[0]) {
      this.waiting.shift();
      this.taken += next.weight;
      this.active += 1;
      next.grant();
    }
  }
}
