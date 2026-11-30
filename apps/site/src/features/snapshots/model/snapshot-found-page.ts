import { LicenceModeSchema } from '@studio/image-search/shared/model/licence.ts';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import type { SnapshotPage } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Array, Function, Option, Schema, Struct } from 'effect';

import { coverageOf, type SnapshotCoverage } from '#src/features/snapshots/model/snapshot-scan.ts';
import { snapshotSummary, SnapshotSummarySchema } from '#src/features/snapshots/model/snapshot-summary.ts';

/**
 * A page of a snapshot search as a model reads it: the licence mode the search ran under, the eligible snapshots of the
 * page (at most `MAX_FOUND_SNAPSHOTS`), the cursor that continues right after the last of them while the providers
 * have more, and what a model must know about how the page was found (a provider that could not answer, a search that
 * stopped at its budget).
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
 * The warning that a stalled page stopped before the round the provider belongs to, for each provider that did not answer,
 * with when it may, as the provider asked; none for a page that did not stall. The page keeps what the rounds before it took,
 * and its cursor is the one to ask again with.
 */
const stalledWarnings = (coverage: SnapshotCoverage): readonly string[] => {
  if (!coverage.isStalled) {
    return [];
  }

  return Array.map(coverage.issues, (issue) => {
    const after = Option.match(issue.retryAfter, {
      onNone: Function.constant(''),
      onSome: (seconds) => {
        return ` (after ${seconds} s)`;
      },
    });

    return `Stopped early: ${issue.provider} did not answer; call again later with nextCursor${after}.`;
  });
};

/**
 * What a model must know about how the page was found: the providers that could not answer and a search that stopped at
 * its request budget.
 */
const warningsOf = (page: SnapshotPage): readonly string[] => {
  const coverage = coverageOf([page]);

  return [
    ...Array.map(coverage.issues, (issue) => {
      return issue.message;
    }),
    ...stalledWarnings(coverage),
    ...warningWhen(coverage.isBudgetSpent, 'The search stopped at its request budget while a provider had more; continue with nextCursor for more.'),
  ];
};

/**
 * The page as a model reads it, found under the licence mode.
 */
export const foundPage = (page: SnapshotPage, licenceMode: SnapshotFound['licenceMode']): SnapshotFound => {
  return {
    ...Struct.pick(page, ['nextCursor']),
    licenceMode,
    snapshots: Array.map(page.snapshots, snapshotSummary),
    warnings: warningsOf(page),
  };
};
