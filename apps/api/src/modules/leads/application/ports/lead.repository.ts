export interface LeadRow {
  readonly userId: string;
  readonly optedInAt: Date;
  readonly source: string | null;
}

export interface LeadRepository {
  /** Everyone who said yes to news and has not taken it back. */
  listWantingNews(): Promise<LeadRow[]>;
}
