////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { z } from 'zod';
////////////////////////////////////////////////////////////////////////////////////////??

/** Every failure: a sentence for a person, and the stable reason a caller branches on. */
export const zErrorBody = z.looseObject({
  message: z.string(),
  error: z.string().optional(),
});
export type ErrorBody = z.infer<typeof zErrorBody>;

/** A row id: a uuid v7 written by the API. */
export const zId = z.uuid();

/** Times travel as 0.x wrote them, `YYYY-MM-DD HH:MM:SS` in UTC: an editor that was open before a release still reads them. */
export const zTimestamp = z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

/** Text as one line: control characters become spaces, because the database holds no NUL and a list shows one line. */
export const oneLine = (text: string): string => text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').trim();

/** One line of text that somebody's browser made, not typed. It is not refused for a control character, since nobody could correct it. */
export const lineOf = (maxChars: number) =>
  z
    .string()
    .overwrite(oneLine)
    .max(maxChars, `Use at most ${maxChars} characters`);

/** Done, and nothing to say about it. */
export const zOkBody = z.object({ ok: z.literal(true) });
export type OkBody = z.infer<typeof zOkBody>;

export const zHealthBody = z.object({
  ok: z.boolean(),
  database: z.enum(['ok', 'down']),
  version: z.string(),
  uptimeSeconds: z.number().int(),
});
export type HealthBody = z.infer<typeof zHealthBody>;
