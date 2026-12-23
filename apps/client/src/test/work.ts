/**
 * How long this takes to work out, in milliseconds. By what the processor did for it and not by the clock, which goes on
 * while a busy machine does something else.
 */
export const workOf = (task: () => void): number => {
  const before = process.threadCpuUsage();
  task();
  const { user, system } = process.threadCpuUsage(before);
  return (user + system) / 1000;
};

/**
 * What a text of this length may take when the work grows with the text: twice what is fair for four times as much. Work
 * that grows with the square takes twice as long as this. It is asked of the task itself, on the machine that runs it,
 * because a build runner that counts every line is thirty times slower than a laptop.
 */
export const fairWork = (task: (length: number) => void, length: number): number => {
  // The first time it is slow for being new.
  task(length / 4);
  return 8 * workOf(() => task(length / 4)) + 100;
};
