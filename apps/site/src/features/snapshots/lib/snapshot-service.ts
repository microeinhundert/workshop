import { searchSnapshots } from '@studio/image-search/shared/lib/snapshot-search.ts';
import { ProviderBlocks } from '@studio/image-search/shared/model/provider-blocks.ts';
import type { SnapshotSearchStart } from '@studio/image-search/shared/model/snapshot-page.ts';
import { SnapshotProviders } from '@studio/image-search/shared/model/snapshot-provider.ts';
import { Context, Effect, Layer } from 'effect';

import { SnapshotSearchError } from '#src/shared/model/snapshot-search-failures.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Builds the Snapshot Finder's use cases on the providers the application provides.
 */
const make = Effect.gen(function* () {
  const snapshotProviders = yield* SnapshotProviders;
  const providerBlocks = yield* ProviderBlocks;

  /**
   * One page of the gallery's search from its start: a foreign cursor fails validation, and a provider that could not
   * answer fails with a snapshot search error naming it.
   */
  const search = Effect.fn('Snapshots.search')(function* (start: SnapshotSearchStart) {
    return yield* searchSnapshots(start).pipe(
      Effect.provideService(SnapshotProviders, snapshotProviders),
      Effect.provideService(ProviderBlocks, providerBlocks),
      Effect.catchTags({
        SnapshotCursorError: (failure) => {
          return ValidationError.make({
            cause: failure,
            message: failure.message,
          });
        },
        SnapshotProviderError: (failure) => {
          return SnapshotSearchError.make({
            cause: failure,
            message: failure.message,
            provider: failure.provider,
            reason: failure.reason,
          });
        },
      }),
    );
  });

  return {
    search,
  };
});

/**
 * The Snapshot Finder's use cases: one page of the gallery's search, whose provider failures and foreign cursors
 * become Studio failures.
 */
export class SnapshotService extends Context.Service<SnapshotService>()('@studio/site/features/snapshots/lib/snapshot-service/SnapshotService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
