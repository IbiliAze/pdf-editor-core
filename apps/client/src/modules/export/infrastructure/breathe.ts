/**
 * Lets the window draw and hear what was pressed, in the middle of long work. A timer would do it too, but a browser holds
 * the timers of a tab in the background back to one a second, and somebody who waits for a hundred pages looks elsewhere.
 */
export const breathe = (): Promise<void> =>
  new Promise(resolve => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
