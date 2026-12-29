import type { Effect } from 'effect';

import type { FetchFollower } from '#src/features/install/lib/version-fetcher.ts';
import { UpdateState } from '#src/features/install/model/update-state.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * The states in which a newer Version is on its way.
 */
type FetchStep = (typeof UpdateState.cases.Downloading)['Type'] | (typeof UpdateState.cases.Unpacking)['Type'];

/**
 * Follows the fetching of a newer Version, and shows how far it is.
 */
export const updateFollower = ({ size, version }: Version, show: (step: FetchStep) => Effect.Effect<void>): FetchFollower => {
  return {
    onArrived: (received) => {
      return show(
        UpdateState.cases.Downloading.make({
          received,
          size,
          version,
        }),
      );
    },
    onUnpacking: show(
      UpdateState.cases.Unpacking.make({
        version,
      }),
    ),
  };
};
