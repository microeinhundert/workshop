import { DateTime, Function, Result } from 'effect';

import { captureWindowAt } from '#src/shared/model/capture-window.ts';
import { type FilterRule, requireEligibleSnapshot } from '#src/shared/model/eligibility.ts';
import type { SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * The rolling window on 28 November 2026 in Berlin.
 */
const WINDOW = captureWindowAt(DateTime.makeUnsafe('2026-11-28T10:00:00Z'));

/**
 * The rule that drops the snapshot under the filters, or `none` when it passes.
 */
export const droppedBy = (snapshot: Snapshot, filters: SnapshotFilters): 'none' | FilterRule => {
  return Result.match(requireEligibleSnapshot(snapshot, filters, WINDOW), {
    onFailure: (rule): 'none' | FilterRule => {
      return rule;
    },
    onSuccess: Function.constant<'none' | FilterRule>('none'),
  });
};
