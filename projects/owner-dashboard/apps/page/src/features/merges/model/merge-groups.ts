import { isMerged } from '@microeinhundert/owner-dashboard-documents';
import { Array, Filter, Predicate } from 'effect';

import { isReady, isRelease, type Merge } from '#src/features/merges/model/merge.ts';
import { inOrder } from '#src/shared/model/in-order.ts';

/**
 * The merges as they stand apart on the page, each group in its order.
 */
interface MergeGroups {
  readonly later: readonly Merge[];
  readonly ready: readonly Merge[];
  readonly releases: readonly Merge[];
}

/**
 * Sorts the merges into what can be merged now, what comes later, and the releases, which can be merged at any time.
 */
export const mergeGroups = (merges: readonly Merge[]): MergeGroups => {
  const open = Array.filter(inOrder(merges), Predicate.not(isMerged));
  const [releases, changes] = Array.partition(open, Filter.fromPredicate(isRelease));
  const [ready, later] = Array.partition(changes, Filter.fromPredicate(isReady));

  return {
    later,
    ready,
    releases,
  };
};
