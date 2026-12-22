const QUIET_DAYS = 14;
const DAY_MS = 86_400_000;

/** Whether the card after a download may be shown: not for a fortnight after somebody sent it away or followed it. */
export const mayShowPromo = (lastSeen: number, now: number): boolean => !lastSeen || now - lastSeen > QUIET_DAYS * DAY_MS;
