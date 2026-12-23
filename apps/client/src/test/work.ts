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
