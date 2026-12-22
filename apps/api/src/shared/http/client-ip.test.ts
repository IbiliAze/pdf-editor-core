////////////////////////////////////////////////////////////////////////////////////?INFRA
import { clientIpOf } from './client-ip';
////////////////////////////////////////////////////////////////////////////////////////??

describe('clientIpOf', () => {
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
    [' 203.0.113.7 ', '203.0.113.7'],
    ['', undefined],
    ['unknown', undefined],
  ])('reads %j as %j', (ip, expected) => {
    expect(clientIpOf({ ip })).toBe(expected);
  });

  it.each([
    ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::/64'],
    ['2001:0DB8:0001:0002::9', '2001:db8:1:2::/64'],
    ['2001:db8::1', '2001:db8:0:0::/64'],
    ['2001:db8:0:0:1::', '2001:db8:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['fe80::1%eth0', 'fe80:0:0:0::/64'],
  ])('counts %j as everybody in its network, which is one subscriber', (ip, expected) => {
    expect(clientIpOf({ ip })).toBe(expected);
  });
});
