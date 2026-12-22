/** One person who confirmed their address and asked for news. */
export interface Lead {
  readonly email: string;
  readonly optedInAt: Date;
  readonly source: string | null;
  readonly downloads: number;
  readonly createdAt: Date;
}

const HEADER = 'email,opted_in_at,signup_source,downloads,created_at';

const cell = (value: string | number): string => (/[",\r\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value));

/**
 * Text that anybody can write and that somebody will open in a spreadsheet: the campaign in the address a visitor arrived
 * on. A spreadsheet runs a cell that begins with one of these, so it is given a quote mark that makes it text.
 */
const written = (text: string): string => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

const time = (at: Date): string => at.toISOString().slice(0, 19).replace('T', ' ');

/** The list as the mailing tool takes it: CSV, in the order they said yes. */
export const leadLines = (leads: readonly Lead[]): string[] => [
  HEADER,
  ...[...leads]
    .sort((a, b) => a.optedInAt.getTime() - b.optedInAt.getTime())
    .map(lead => [lead.email, time(lead.optedInAt), written(lead.source ?? ''), lead.downloads, time(lead.createdAt)].map(cell).join(',')),
];
