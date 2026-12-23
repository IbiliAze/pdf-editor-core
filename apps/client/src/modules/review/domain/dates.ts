const DATE = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(?:([Z+-])(?:(\d{2})'?(?:(\d{2})'?)?)?)?/;

/** When a date in a PDF was, or nothing for what is none. One that names no zone is taken for one of the reader's own, as others do. */
export const readDate = (written: string | null | undefined): number | undefined => {
  const found = DATE.exec(written?.trim() ?? '');
  if (!found) return undefined;
  const [, year, month = '01', day = '01', hour = '00', minute = '00', second = '00', zone, zoneHours = '00', zoneMinutes = '00'] = found;
  const [y, m, d, h, min, s] = [year, month, day, hour, minute, second].map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31 || h > 23 || min > 59 || s > 59) return undefined;
  if (!zone) return new Date(y, m - 1, d, h, min, s).getTime();
  const ahead = zone === 'Z' ? 0 : (Number(zoneHours) * 60 + Number(zoneMinutes)) * (zone === '-' ? -1 : 1);
  return Date.UTC(y, m - 1, d, h, min, s) - ahead * 60_000;
};

const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const showDate = (at: number): string => WHEN.format(at);
