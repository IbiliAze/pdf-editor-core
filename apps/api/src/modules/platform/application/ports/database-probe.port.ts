/** Whether the database answers a trivial query, quickly. */
export interface DatabaseProbe {
  isReachable(): Promise<boolean>;
}
