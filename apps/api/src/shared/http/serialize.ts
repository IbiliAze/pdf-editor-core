/** A time as the API has always written it, `YYYY-MM-DD HH:MM:SS` in UTC (`zTimestamp` in the contracts). */
export const wireTime = (at: Date): string => at.toISOString().slice(0, 19).replace('T', ' ');
