import { Option } from 'effect';

import { isTicked, type Merge, mergeName } from '#src/features/merges/model/merge.ts';
import type { OwnerChange } from '#src/shared/model/owner-change.ts';

/**
 * Stores that a merge is ticked, or that it is not.
 */
const tick = (merge: Merge, ticked: boolean): Omit<OwnerChange, 'answer' | 'undo'> => {
  return {
    collection: 'merges',
    fieldsAt: (changedAt) => {
      return {
        changedAt,
        ticked,
      };
    },
    id: merge.id,
  };
};

/**
 * Ticks a merge, or takes the tick back where there is one. The answer offers an undo, which has no answer of its own.
 */
export const tickOf = (merge: Merge): OwnerChange => {
  const ticked = !isTicked(merge);

  return {
    ...tick(merge, ticked),
    answer: Option.some(`${ticked ? 'Merged' : 'Open again'}: ${mergeName(merge)}`),
    undo: Option.some({
      ...tick(merge, !ticked),
      answer: Option.none(),
      undo: Option.none(),
    }),
  };
};
