import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

/**
 * One way out of an empty search: what it relaxes, and the filters without it.
 */
export interface SnapshotRelaxation {
  readonly label: string;
  readonly relaxed: SnapshotQuery;
}
