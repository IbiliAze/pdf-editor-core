//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { readDate, showDate } from './dates';
////////////////////////////////////////////////////////////////////////////////////////??

describe('a date in a file', () => {
  it.each([
    ["D:20260105093000+01'00'", Date.UTC(2026, 0, 5, 8, 30)],
    ["D:20260105093000-05'30", Date.UTC(2026, 0, 5, 15, 0)],
    ['D:20260105093007Z', Date.UTC(2026, 0, 5, 9, 30, 7)],
    [" D:20260105093007Z00'00' ", Date.UTC(2026, 0, 5, 9, 30, 7)],
    ['D:20260105093000+02', Date.UTC(2026, 0, 5, 7, 30)],
  ])('is a moment, whatever its zone: %s', (written, at) => {
    expect(readDate(written)).toBe(at);
  });

  it('is one of the reader’s own when it names no zone, and begins where it stops', () => {
    expect(readDate('D:20260105093000')).toBe(new Date(2026, 0, 5, 9, 30).getTime());
    expect(readDate('D:202603')).toBe(new Date(2026, 2, 1).getTime());
    expect(readDate('D:2026')).toBe(new Date(2026, 0, 1).getTime());
  });

  it.each([undefined, null, '', 'yesterday', '2026-01-05', 'D:20261305', 'D:20260132', 'D:2026010525', 'D:202601052361', 'D:20260105235961'])(
    'is none when it is not one: %s',
    written => {
      expect(readDate(written)).toBeUndefined();
    },
  );

  it('is shown as people write it', () => {
    expect(showDate(new Date(2026, 0, 5, 9, 30).getTime())).toBe('5 Jan 2026, 09:30');
  });
});
