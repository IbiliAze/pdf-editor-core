////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { z } from 'zod';
//////////////////////////////////////////////////////////////////////////////////?SCHEMAS
import { lineOf, zId, zTimestamp } from './common';
import { DOWNLOADS_LISTED, DOWNLOADS_LISTED_MAX, DOWNLOAD_PAGES_MAX, FILENAME_MAX_CHARS } from './limits';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * All the server is ever told about a document: what its file is called, how many pages it has and how large it is.
 * Never a byte, a word, a form's answer or a picture from it. A field added here is a promise broken on the home page.
 */
export const zRecordDownload = z.strictObject({
  filename: lineOf(FILENAME_MAX_CHARS).min(1, 'Name the file'),
  pageCount: z.coerce.number().int().min(0).max(DOWNLOAD_PAGES_MAX).default(0),
  byteSize: z.coerce.number().int().min(0).default(0),
});
export type RecordDownload = z.infer<typeof zRecordDownload>;

/** Any number is brought into range and anything else is the default, as in 0.x: a list is worth more than a refusal. */
export const zDownloadListQuery = z.strictObject({
  limit: z.coerce
    .number()
    .overwrite(asked => Math.min(DOWNLOADS_LISTED_MAX, Math.max(1, Math.trunc(asked))))
    .catch(DOWNLOADS_LISTED)
    .default(DOWNLOADS_LISTED),
});
export type DownloadListQuery = z.infer<typeof zDownloadListQuery>;

export const zDownload = z.object({
  id: zId,
  filename: z.string(),
  pageCount: z.number().int(),
  byteSize: z.number().int(),
  createdAt: zTimestamp,
});
export type Download = z.infer<typeof zDownload>;

/** The account's own downloads, newest first. */
export const zDownloadListBody = z.object({ downloads: z.array(zDownload) });
export type DownloadListBody = z.infer<typeof zDownloadListBody>;
