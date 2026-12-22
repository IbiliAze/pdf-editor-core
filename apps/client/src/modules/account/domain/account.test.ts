//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { pagesLabel, sizeLabel } from './downloadLine';
import { mayDownload, standingOf, type Standing } from './standing';
////////////////////////////////////////////////////////////////////////////////////////??

const account = (verified: boolean) => ({ email: 'a@example.com', verified, createdAt: '2026-01-01T00:00:00.000Z', marketingOptIn: false });

describe('where somebody stands', () => {
  it.each<[Standing, Parameters<typeof standingOf>[0]]>([
    ['unknown', {}],
    ['confirmed', { account: account(true) }],
    ['unconfirmed', { account: account(false) }],
    ['none', { refusedWith: 401 }],
    ['none', { account: account(true), refusedWith: 401 }],
    ['away', { refusedWith: 0 }],
    ['away', { refusedWith: 502 }],
  ])('is %s for %j', (standing, answer) => {
    expect(standingOf(answer)).toBe(standing);
  });

  it('holds nobody up while the server is away', () => {
    expect((['confirmed', 'away', 'none', 'unconfirmed', 'unknown'] as const).map(mayDownload)).toEqual([true, true, false, false, false]);
  });
});

describe('a line in the list of downloads', () => {
  it('says the size and the pages as a person would', () => {
    expect([0, 900, 2048, 5_400_000].map(sizeLabel)).toEqual(['—', '900 B', '2 KB', '5.1 MB']);
    expect([1, 3].map(pagesLabel)).toEqual(['1 page', '3 pages']);
  });
});
