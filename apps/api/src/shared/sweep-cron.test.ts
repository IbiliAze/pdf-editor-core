////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Logger } from '@nestjs/common';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { SWEEP_EVERY_MS, SweepCron } from './sweep-cron';
////////////////////////////////////////////////////////////////////////////////////////??

class TestCron extends SweepCron {
  constructor(execute: () => Promise<number>, everyMs?: number) {
    super({ execute }, { everyMs, loggerName: 'TestSweep', deletedLine: deleted => `Deleted ${deleted} things.`, failedLine: 'A sweep of things failed' });
  }
}

describe('SweepCron', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('ticks once an hour', () => {
    expect(SWEEP_EVERY_MS).toBe(60 * 60_000);
  });

  it('starts once: the second start is refused', async () => {
    const cron = new TestCron(async () => 0);
    expect(cron.start()).toBe(true);
    expect(cron.start()).toBe(false);
    await cron.beforeApplicationShutdown();
  });

  it('runs the use case at the start and then on its interval, until shutdown', async () => {
    vi.useFakeTimers();
    const execute = vi.fn(async () => 0);
    const cron = new TestCron(execute);
    cron.start();
    expect(execute).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(SWEEP_EVERY_MS - 1);
    expect(execute).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(execute).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(SWEEP_EVERY_MS * 2);
    expect(execute).toHaveBeenCalledTimes(4);
    await cron.beforeApplicationShutdown();
    await vi.advanceTimersByTimeAsync(SWEEP_EVERY_MS * 3);
    expect(execute).toHaveBeenCalledTimes(4);
  });

  it('runs as often as its cron says, when it says', async () => {
    vi.useFakeTimers();
    const execute = vi.fn(async () => 0);
    const cron = new TestCron(execute, 1_000);
    cron.start();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(execute).toHaveBeenCalledTimes(4);
    await cron.beforeApplicationShutdown();
  });

  it('does not keep the process alive for its timer', async () => {
    const setter = vi.spyOn(globalThis, 'setInterval');
    const cron = new TestCron(async () => 0);
    cron.start();
    const timer = setter.mock.results[0]?.value as NodeJS.Timeout;
    expect(timer.hasRef()).toBe(false);
    await cron.beforeApplicationShutdown();
  });

  it('never doubles a tick: a tick while one runs is that one, and the next runs once it ends', async () => {
    let finish: (deleted: number) => void = () => undefined;
    const execute = vi.fn(() => new Promise<number>(resolve => (finish = resolve)));
    const cron = new TestCron(execute);
    const first = cron.tick();
    expect(cron.tick()).toBe(first);
    expect(execute).toHaveBeenCalledTimes(1);
    finish(0);
    await first;

    const second = cron.tick();
    expect(second).not.toBe(first);
    finish(0);
    await second;
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('makes shutdown wait for a tick that is running', async () => {
    let finish: (deleted: number) => void = () => undefined;
    const cron = new TestCron(() => new Promise<number>(resolve => (finish = resolve)));
    void cron.tick();

    let settled = false;
    const shutdown = cron.beforeApplicationShutdown().then(() => (settled = true));
    await new Promise(resolve => setImmediate(resolve));
    expect(settled).toBe(false);
    finish(0);
    await shutdown;
    expect(settled).toBe(true);
  });

  it('logs how many rows went, and only when some did', async () => {
    const logged = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await new TestCron(async () => 0).tick();
    expect(logged).not.toHaveBeenCalled();
    await new TestCron(async () => 3).tick();
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith('Deleted 3 things.');
  });

  it('logs one line for a tick that throws, with the trace and no data, then runs the next', async () => {
    const failed = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const logged = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const execute = vi.fn<() => Promise<number>>().mockRejectedValueOnce(new Error('database gone')).mockResolvedValueOnce(2);
    const cron = new TestCron(execute);

    await expect(cron.tick()).resolves.toBeUndefined();
    expect(failed).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledWith(expect.stringMatching(/^A sweep of things failed: Error: database gone/));

    await cron.tick();
    expect(execute).toHaveBeenCalledTimes(2);
    expect(logged).toHaveBeenCalledWith('Deleted 2 things.');
    expect(failed).toHaveBeenCalledTimes(1);
  });
});
