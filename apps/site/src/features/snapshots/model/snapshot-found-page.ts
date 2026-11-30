import { LicenceModeSchema } from '@studio/image-search/shared/model/licence.ts';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import type { SnapshotPage } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Array, Schema, Struct } from 'effect';

import { coverageOf } from '#src/features/snapshots/model/snapshot-scan.ts';
import { snapshotSummary, SnapshotSummarySchema } from '#src/features/snapshots/model/snapshot-summary.ts';

/**
 * The most snapshots a model is shown of one search page.
 */
export const MAX_FOUND_SNAPSHOTS = 12;

/**
 * A page of a snapshot search as a model reads it: the licence mode the search ran under, the best ranked eligible
 * snapshots of the page, the cursor of the page after it while the providers have more, and what a model must know about
 * how the page was found (a provider that could not answer, a search that stopped at its budget, snapshots left out).
 */
export const SnapshotFoundSchema = Schema.Struct({
  licenceMode: LicenceModeSchema,
  nextCursor: Schema.optionalKey(SnapshotCursorSchema),
  snapshots: Schema.Array(SnapshotSummarySchema),
  warnings: Schema.Array(Schema.String),
});

/**
 * A page of a snapshot search as a model reads it, as {@link SnapshotFoundSchema} decodes it.
 */
export type SnapshotFound = typeof SnapshotFoundSchema.Type;

/**
 * The warning, when its condition holds.
 */
const warningWhen = (condition: boolean, warning: string): readonly string[] => {
  if (!condition) {
    return [];
  }

  return [warning];
};

/**
 * What a model must know about how the page was found: the providers that could not answer, a search that stopped at
 * its request budget, and the snapshots of the page that are not listed.
 */
const warningsOf = (page: SnapshotPage): readonly string[] => {
  const coverage = coverageOf([page]);

  return [
    ...Array.map(coverage.issues, (issue) => {
      return issue.message;
    }),
    ...warningWhen(coverage.isBudgetSpent, 'The search stopped at its request budget while a provider had more; continue with nextCursor for more.'),
    ...warningWhen(page.snapshots.length > MAX_FOUND_SNAPSHOTS, `The page held ${page.snapshots.length} eligible snapshots; the ${MAX_FOUND_SNAPSHOTS} best ranked are listed, and nextCursor continues after the page.`),
  ];
};

/**
 * The page as a model reads it, found under the licence mode.
 */
export const foundPage = (page: SnapshotPage, licenceMode: SnapshotFound['licenceMode']): SnapshotFound => {
  return {
    ...Struct.pick(page, ['nextCursor']),
    licenceMode,
    snapshots: Array.map(Array.take(page.snapshots, MAX_FOUND_SNAPSHOTS), snapshotSummary),
    warnings: warningsOf(page),
  };
};
