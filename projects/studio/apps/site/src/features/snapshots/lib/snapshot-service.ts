import { snapshotDetail } from '@microeinhundert/studio-image-search/shared/lib/snapshot-detail.ts';
import { searchSnapshots } from '@microeinhundert/studio-image-search/shared/lib/snapshot-search.ts';
import { ProviderBlocks } from '@microeinhundert/studio-image-search/shared/model/provider-blocks.ts';
import type { SnapshotCursorError, SnapshotNotFoundError, SnapshotProviderError } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { SnapshotSearchStart } from '@microeinhundert/studio-image-search/shared/model/snapshot-page.ts';
import { SnapshotProviders } from '@microeinhundert/studio-image-search/shared/model/snapshot-provider.ts';
import { Context, Effect, Layer } from 'effect';

import { SnapshotSearchError } from '#src/shared/model/snapshot-search-failures.ts';
import { NotFoundError, ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * A provider that could not answer, as the Studio failure that names it.
 */
const providerFailure = (failure: SnapshotProviderError) => {
  return SnapshotSearchError.make({
    cause: failure,
    message: failure.message,
    provider: failure.provider,
    reason: failure.reason,
  });
};

/**
 * A cursor the finder did not issue, as invalid input.
 */
const invalidInput = (failure: SnapshotCursorError) => {
  return ValidationError.make({
    cause: failure,
    message: failure.message,
  });
};

/**
 * A photograph the provider does not hold, as not found.
 */
const notFound = (failure: SnapshotNotFoundError) => {
  return NotFoundError.make({
    cause: failure,
    message: failure.message,
  });
};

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
        SnapshotCursorError: invalidInput,
        SnapshotProviderError: providerFailure,
      }),
    );
  });

  /**
   * The detail of one snapshot, asked of the provider its id names: a photograph the provider does not hold fails not
   * found, and a provider that could not answer fails with a snapshot search error naming it.
   */
  const detail = Effect.fn('Snapshots.detail')(function* (id: SnapshotId) {
    return yield* snapshotDetail(id).pipe(
      Effect.provideService(SnapshotProviders, snapshotProviders),
      Effect.catchTags({
        SnapshotNotFoundError: notFound,
        SnapshotProviderError: providerFailure,
      }),
    );
  });

  return {
    detail,
    search,
  };
});

/**
 * The Snapshot Finder's use cases: one page of the gallery's search and the detail of one snapshot, whose provider
 * failures, missing photographs and foreign cursors become Studio failures.
 */
export class SnapshotService extends Context.Service<SnapshotService>()('@microeinhundert/studio-site/features/snapshots/lib/snapshot-service/SnapshotService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
