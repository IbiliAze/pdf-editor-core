////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { FastifyRequest } from 'fastify';
import { isIP } from 'node:net';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The caller's address, as the limits count it: Fastify's `request.ip`, which is the address nginx appended to
 * `X-Forwarded-For` (`trustProxyHop`), never the left-most entry, which the client writes. An IPv4 address mapped into
 * IPv6 is unwrapped, and anything that is not then an address counts as unknown. An IPv6 address counts as its /64: one
 * subscriber has all 18 quintillion of those, and would otherwise have a new address for every guess.
 */
export const clientIpOf = (request: Pick<FastifyRequest, 'ip'>): string | undefined => {
  const address = request.ip?.trim().replace(/^::ffff:/i, '');
  if (!address || !isIP(address)) return undefined;
  return isIP(address) === 6 ? networkOf(address) : address;
};

/** `2001:db8::1` as `2001:db8:0:0::/64`. */
const networkOf = (address: string): string => {
  // A URL writes an address the one short way, whatever way it came. The zone (`%eth0`) is this machine's own business.
  const [head = '', tail] = new URL(`http://[${address.replace(/%.*$/, '')}]`).hostname.slice(1, -1).split('::');
  const groups = (part: string | undefined): string[] => (part ? part.split(':') : []);
  const [before, after] = [groups(head), groups(tail)];
  const all = [...before, ...Array<string>(8 - before.length - after.length).fill('0'), ...after];
  return `${all.slice(0, 4).join(':')}::/64`;
};
