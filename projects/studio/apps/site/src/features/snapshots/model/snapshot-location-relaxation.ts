import { Array, Predicate } from 'effect';

import type { SnapshotRelaxation } from '#src/features/snapshots/model/snapshot-relaxation.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

/**
 * The relaxation that includes locations inferred from categories and tags, while a country or a place is asked for
 * and only the camera's coordinates and capture-location metadata count. A location nothing supports is never let in.
 */
export const locationRelaxationOf = (query: SnapshotQuery): readonly SnapshotRelaxation[] => {
  const isAsking = Array.some([query.country, query.place], Predicate.isNotUndefined);

  if (!isAsking || query.locationEvidence !== 'strict') {
    return [];
  }

  return [
    {
      label: 'Include locations inferred from categories and tags',
      relaxed: {
        ...query,
        locationEvidence: 'with-inferred',
      },
    },
  ];
};
