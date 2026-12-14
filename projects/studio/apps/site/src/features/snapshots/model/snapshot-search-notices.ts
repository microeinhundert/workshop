import { SnapshotProviderNameSchema } from '@microeinhundert/studio-image-search';
import { Array, Schema } from 'effect';

import { captureDateNotes, issueLabel } from '#src/features/snapshots/model/snapshot-provider-notes.ts';
import type { SnapshotScanCoverage } from '#src/features/snapshots/model/snapshot-scan.ts';

/**
 * One thing the search says about itself: what it stands for (`key`, unique among its siblings: a provider's name, or
 * `budget`) and its words.
 */
export const SnapshotNoticeSchema = Schema.Struct({
  key: Schema.Union([SnapshotProviderNameSchema, Schema.Literal('budget')]),
  text: Schema.String,
});

/**
 * What the search says about itself, in two groups: the providers that could not answer (`issues`), and the notes
 * about the search (`about`).
 */
export const SnapshotSearchNoticesSchema = Schema.Struct({
  about: Schema.Array(SnapshotNoticeSchema),
  issues: Schema.Array(SnapshotNoticeSchema),
});

/**
 * The warning that the request budget, not the provider, ended the scan, so more snapshots may match further on; none
 * while it did not.
 */
const budgetNotices = (coverage: SnapshotScanCoverage): readonly (typeof SnapshotNoticeSchema.Type)[] => {
  if (!coverage.isBudgetSpent) {
    return [];
  }

  return [
    {
      key: 'budget',
      text: `Filters may limit coverage: ${coverage.candidates} candidates checked in ${coverage.requests} requests, and more may match further on.`,
    },
  ];
};

/**
 * Everything the search says about itself: a notice for each provider of the last page that could not answer, a note
 * for each that states no capture date, and the warning that the request budget ended the scan.
 */
export const searchNoticesOf = (coverage: SnapshotScanCoverage): typeof SnapshotSearchNoticesSchema.Type => {
  return {
    about: [
      ...Array.map(captureDateNotes(coverage.providers), ({ note, provider }) => {
        return {
          key: provider,
          text: note,
        };
      }),
      ...budgetNotices(coverage),
    ],
    issues: Array.map(coverage.issues, (issue) => {
      return {
        key: issue.provider,
        text: issueLabel(issue),
      };
    }),
  };
};

/**
 * How many notices the search has, both groups together.
 */
export const noticeCountOf = (notices: typeof SnapshotSearchNoticesSchema.Type) => {
  return notices.issues.length + notices.about.length;
};

/**
 * What the button that opens a search's notices is called: with how many there are.
 */
export const noticesLabel = (count: number) => {
  return `Search notices (${count})`;
};

/**
 * The notices of a search that scanned nothing yet: none.
 */
export const NO_SEARCH_NOTICES: typeof SnapshotSearchNoticesSchema.Type = {
  about: [],
  issues: [],
};
