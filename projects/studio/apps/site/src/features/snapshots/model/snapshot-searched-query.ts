import { Option, Schema } from 'effect';

import type { SnapshotPreferences } from '#src/features/snapshots/model/snapshot-choices.ts';
import { DEFAULT_SNAPSHOT_QUERY, type SnapshotQuery, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * Whether two sets of filters are the same.
 */
export const isSameQuery = Schema.toEquivalence(SnapshotQuerySchema);

/**
 * Whether an address names no filter: every filter holds its default and there is no free text.
 */
export const namesNoFilter = (address: SnapshotQuery) => {
  return isSameQuery(address, DEFAULT_SNAPSHOT_QUERY);
};

/**
 * What decides the filters a search runs with: the filters the address names, whether the person changed a filter on
 * this visit, and the person's saved defaults, none while they load.
 */
export interface SearchedQueryInputs {
  readonly address: SnapshotQuery;
  readonly isTouched: boolean;
  readonly preferences: Option.Option<SnapshotPreferences>;
}

/**
 * The filters a search runs with: the address's when it names any filter or the person changed one on this visit, else
 * the person's saved defaults, so a link with filters wins over them. None while the defaults still load for an address
 * that names no filter, so the page searches once, with the filters it keeps.
 */
export const searchedQuery = ({ address, isTouched, preferences }: SearchedQueryInputs): Option.Option<SnapshotQuery> => {
  if (isTouched || !namesNoFilter(address)) {
    return Option.some(address);
  }

  return preferences;
};
