////////////////////////////////////////////////////////////////////////////////////?PORTS
import { InProcessWorkStillGoing } from './work-still-going';
////////////////////////////////////////////////////////////////////////////////////////??

describe('InProcessWorkStillGoing', () => {
  it('waits for all of it, what starts meanwhile included, and is not ended by work that fails', async () => {
    const unheard = vi.fn();
    process.on('unhandledRejection', unheard);
    try {
      const going = new InProcessWorkStillGoing();
      const order: string[] = [];
      const failing = Promise.reject(new Error('the write was refused'));
      failing.catch(() => order.push('handled by its caller'));
      going.track(failing);
      going.track(
        new Promise<void>(resolve => setTimeout(resolve, 5)).then(() => {
          going.track(new Promise<void>(resolve => setTimeout(resolve, 5)).then(() => order.push('started meanwhile')));
        }),
      );
      await new Promise(resolve => setTimeout(resolve, 1));
      await going.settled();
      expect(order).toEqual(['handled by its caller', 'started meanwhile']);
      expect(unheard).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unheard);
    }
  });
});
