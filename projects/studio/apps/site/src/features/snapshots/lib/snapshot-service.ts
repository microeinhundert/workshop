import { ProviderBlocks, type SnapshotCursorError, type SnapshotId, type SnapshotNotFoundError, type SnapshotPage, type SnapshotProviderError, SnapshotProviders, type SnapshotSearchStart } from '@microeinhundert/studio-image-search';
import { searchSnapshots, snapshotDetail } from '@microeinhundert/studio-image-search/server';
import { Context, Effect, Layer } from 'effect';

import { SnapshotChoiceService } from '#src/features/snapshots/lib/snapshot-choice-service.ts';
import { searchStartOf, type SnapshotFindRequest } from '#src/features/snapshots/model/snapshot-find-request.ts';
import { foundPage } from '#src/features/snapshots/model/snapshot-found-page.ts';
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
 * One page of a search as a model reads it, on the gallery's search: the person's saved search defaults, narrowed by
 * what the request names, under their saved licence mode, which no request relaxes.
 */
const findWith = <Failure, Requirements>(choice: SnapshotChoiceService['Service'], search: (start: SnapshotSearchStart) => Effect.Effect<SnapshotPage, Failure, Requirements>) => {
  return Effect.fn('Snapshots.find')(function* (request: SnapshotFindRequest) {
    const preferences = yield* choice.readSnapshotPreferences();
    const page = yield* search(searchStartOf(preferences, request));

    return foundPage(page, preferences.licenceMode);
  });
};

/**
 * Builds the Snapshot Finder's use cases on the providers the application provides.
 */
const make = Effect.gen(function* () {
  const snapshotChoice = yield* SnapshotChoiceService;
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
    find: findWith(snapshotChoice, search),
    search,
  };
});

/**
 * The Snapshot Finder's use cases: one page of the gallery's search, one page as a model reads it and the detail of one
 * snapshot, whose provider failures, missing photographs and foreign cursors become Studio failures.
 */
export class SnapshotService extends Context.Service<SnapshotService>()('@microeinhundert/studio-site/features/snapshots/lib/snapshot-service/SnapshotService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
