////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { BlockList } from 'node:net';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The networks a proxy reaches the API from: the Swarm overlay and bridge networks (RFC 1918, IPv6 unique-local) and
 * loopback, for Next's rewrites in development and `app.inject()`. The API publishes no port in production, so a peer
 * outside them is not nginx.
 */
const PROXY_NETWORKS = new BlockList();
PROXY_NETWORKS.addSubnet('10.0.0.0', 8, 'ipv4');
PROXY_NETWORKS.addSubnet('172.16.0.0', 12, 'ipv4');
PROXY_NETWORKS.addSubnet('192.168.0.0', 16, 'ipv4');
PROXY_NETWORKS.addSubnet('127.0.0.0', 8, 'ipv4');
PROXY_NETWORKS.addAddress('::1', 'ipv6');
PROXY_NETWORKS.addSubnet('fc00::', 7, 'ipv6');

/**
 * Fastify's `trustProxy`: one proxy stands in front of the API, so `request.ip` is the address it appended to
 * `X-Forwarded-For`. Only the first hop is trusted, and only from a proxy network. `true` would trust every hop and
 * answer the left-most entry, which the client writes, so a caller could pick its own address for the limits, which count by
 * it. Fastify 5 ignores a hop count (`trustProxy: 1`), because it cannot tell a proxy from a client that reached
 * the port directly, so the peer's address is checked here instead (as in ticketops-api).
 */
export const trustProxyHop = (address: string, hop: number): boolean => hop === 0 && isProxyAddress(address);

const isProxyAddress = (address: string): boolean => {
  try {
    return PROXY_NETWORKS.check(address, address.includes(':') ? 'ipv6' : 'ipv4');
  } catch {
    return false;
  }
};
