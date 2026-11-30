import type { SnapshotProviderName } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Array, Option, Result } from 'effect';

import type { ProviderIssue } from '#src/features/snapshots/model/snapshot-scan.ts';

/**
 * A provider that never states when a photograph was taken, and what the gallery says about it.
 */
interface NoCaptureDateNote {
  readonly note: string;
  readonly provider: SnapshotProviderName;
}

/**
 * What the gallery says about a provider that never states when a photograph was taken: the strict capture date filter
 * drops its photographs unless the origin they come from gives a date.
 */
const NO_CAPTURE_DATE_NOTES: readonly NoCaptureDateNote[] = [
  {
    note: 'Openverse states no capture date, so its photographs pass the capture date filter only when the provider they come from gives one.',
    provider: 'openverse',
  },
];

/**
 * The notes about the capture dates of the providers that answered, one per provider that states none.
 */
export const captureDateNotes = (providers: readonly SnapshotProviderName[]) => {
  return Array.filterMap(NO_CAPTURE_DATE_NOTES, (entry) => {
    if (!Array.contains(providers, entry.provider)) {
      return Result.failVoid;
    }

    return Result.succeed(entry.note);
  });
};

/**
 * What the gallery says of a provider that could not answer: the message that names it, and how long it asked to wait.
 */
export const issueLabel = (issue: ProviderIssue) => {
  return Option.match(issue.retryAfter, {
    onNone: () => {
      return issue.message;
    },
    onSome: (seconds) => {
      return `${issue.message} (it asked to wait ${seconds} s)`;
    },
  });
};
