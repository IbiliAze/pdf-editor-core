////////////////////////////////////////////////////////////////////////////////////?INFRA
import { QUEUE_TIMEOUT_MS, Slots } from './slots';
////////////////////////////////////////////////////////////////////////////////////////??

const held = () => {
  let release = (): void => undefined;
  const done = new Promise<void>(resolve => (release = resolve));
  return { done, release };
};
const busy = () => new Error('busy');

describe('Slots', () => {
  it('runs no more than its size at once, and the rest in the order they came', async () => {
    const slots = new Slots(1, busy);
    const first = held();
    const order: string[] = [];
    const runs = [slots.run(() => first.done.then(() => order.push('first'))), slots.run(async () => order.push('second')), slots.run(async () => order.push('third'))];
    expect(slots.stats()).toEqual({ active: 1, queued: 2, concurrency: 1 });
    first.release();
    await Promise.all(runs);
    expect(order).toEqual(['first', 'second', 'third']);
    expect(slots.stats()).toEqual({ active: 0, queued: 0, concurrency: 1 });
  });

  it('gives the place back when the work throws', async () => {
    const slots = new Slots(1, busy);
    await expect(slots.run(async () => Promise.reject(new Error('stop')))).rejects.toThrow('stop');
    await expect(slots.run(async () => 'next')).resolves.toBe('next');
  });

  it('refuses whoever has waited too long, and keeps their turn for nobody', async () => {
    vi.useFakeTimers();
    try {
      const slots = new Slots(1, busy);
      const first = held();
      const running = slots.run(() => first.done);
      const refused = expect(slots.run(async () => 'never')).rejects.toThrow('busy');
      await vi.advanceTimersByTimeAsync(QUEUE_TIMEOUT_MS);
      await refused;
      expect(slots.stats()).toEqual({ active: 1, queued: 0, concurrency: 1 });
      first.release();
      await running;
      expect(slots.stats().active).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('with weights', () => {
    it('runs together what fits together, and something too heavy for that alone', async () => {
      const slots = new Slots(10, busy);
      const [light, other] = [held(), held()];
      const runs = [slots.run(() => light.done, 4), slots.run(() => other.done, 6)];
      const heavy = slots.run(async () => slots.stats().active, 1_000);
      expect(slots.stats()).toMatchObject({ active: 2, queued: 1 });
      light.release();
      other.release();
      await Promise.all(runs);
      await expect(heavy).resolves.toBe(1);
    });

    it('does not let light work pass a heavy one that is waiting, until that one gives up', async () => {
      vi.useFakeTimers();
      try {
        const slots = new Slots(10, busy);
        const [first, light] = [held(), held()];
        const running = slots.run(() => first.done, 6);
        const heavy = expect(slots.run(async () => 'never', 8)).rejects.toThrow('busy');
        await vi.advanceTimersByTimeAsync(1_000);
        const behind = slots.run(() => light.done, 2);
        expect(slots.stats()).toMatchObject({ active: 1, queued: 2 });
        await vi.advanceTimersByTimeAsync(QUEUE_TIMEOUT_MS - 1_000);
        await heavy;
        expect(slots.stats()).toMatchObject({ active: 2, queued: 0 });
        first.release();
        light.release();
        await Promise.all([running, behind]);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
