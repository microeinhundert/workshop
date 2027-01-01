import { isTicked } from '@microeinhundert/owner-dashboard-documents';

import { type Merge, mergeName } from '#src/features/merges/model/merge.ts';
import type { OwnerChange } from '#src/shared/model/owner-change.ts';
import { tickChange } from '#src/shared/model/tick-change.ts';

/**
 * Ticks a merge, or takes the tick back where there is one.
 */
export const mergeTick = (merge: Merge): OwnerChange => {
  const willBeTicked = !isTicked(merge);

  return tickChange({
    answer: `${willBeTicked ? 'Merged' : 'Open again'}: ${mergeName(merge)}`,
    collection: 'merges',
    fieldOf: (ticked) => {
      return {
        ticked,
      };
    },
    id: merge.id,
    isTicked: willBeTicked,
  });
};
