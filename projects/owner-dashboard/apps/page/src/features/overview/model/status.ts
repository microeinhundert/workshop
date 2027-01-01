import type { StatusFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, DateTime, Duration, type Option } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';

/**
 * Six checks missed: a session looks every half hour.
 */
const STALE_AFTER = Duration.hours(3);

/**
 * What a session found at its last check.
 */
export type Status = ReadDocument<typeof StatusFieldsSchema.Type>;

/**
 * Whether the last check is too long ago to be trusted.
 */
export const isStale = (checkedAt: DateTime.Utc, now: DateTime.Zoned): boolean => {
  return Duration.isGreaterThan(DateTime.distance(checkedAt, now), STALE_AFTER);
};

/**
 * The one status that the sessions keep, whatever else its collection holds.
 */
export const currentStatus = (statuses: readonly Status[]): Option.Option<Status> => {
  return Array.findFirst(statuses, ({ id }) => {
    return id === 'now';
  });
};
