import { DateTime, Effect } from 'effect';

/**
 * The UTC time an ISO 8601 date-time names, such as `2026-11-03T09:00:00Z`; a test whose time does not parse fails
 * loudly.
 */
export const utcTime = (iso: string) => {
  return DateTime.make(iso).pipe(Effect.fromOption, Effect.orDie);
};
