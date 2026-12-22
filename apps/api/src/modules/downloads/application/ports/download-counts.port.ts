/** How many downloads each account that has any has made, by its id. */
export interface DownloadCounts {
  byAccount(): Promise<ReadonlyMap<string, number>>;
}
