const PDF_DATE = /^(?:D:)?(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/;

/** `D:20240503140200+01'00'` as `3 May 2024 at 14:02`, by the clock of whoever made the file. What is no date is given back as it is. */
export const dateInWords = (written: string): string => {
  const parts = PDF_DATE.exec(written.trim());
  if (!parts) return written;
  const [, year, month = '01', day = '01', hour, minute = '00'] = parts;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour ?? 0), Number(minute)));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(hour && { hour: '2-digit', minute: '2-digit' }),
  }).format(date);
};
