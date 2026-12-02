import { Match } from 'effect';

import type { SnapshotNotFoundError, SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';

/**
 * What a detail failure says, for a test: the tag of a provider's reason, or `SnapshotNotFoundError` with its message.
 */
export const failureLabel = (failure: SnapshotNotFoundError | SnapshotProviderError) => {
  return Match.value(failure).pipe(
    Match.tag('SnapshotProviderError', (provider) => {
      return provider.reason._tag;
    }),
    Match.tag('SnapshotNotFoundError', (missing) => {
      return `${missing._tag}: ${missing.message}`;
    }),
    Match.exhaustive,
  );
};
