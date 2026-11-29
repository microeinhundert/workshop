// @vitest-environment happy-dom
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { ResultPageEvents } from '#src/features/results/pages/result-page/result-page-messages.ts';
import { ResultPageNoDeps } from '#src/features/results/pages/result-page/result-page.ts';
import { LibraryViewerEvents } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { LibraryViewer } from '#src/features/results/ui/library-viewer/library-viewer.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';

/**
 * The result the page addresses.
 */
const ADDRESS = generationRef('draft', 'result');

/**
 * The alert that tells why the result could not load.
 */
const ALERT = HtmlLocator.role('alert');

/**
 * A scene of the page of the result.
 */
const resultScene = HtmlScene.make(ResultPageNoDeps, {
  address: ADDRESS,
});

describe('Result page scenes', () => {
  it.effect('draws the loading result in its viewer, without an alert', () => {
    return Effect.gen(function* () {
      const scene = yield* resultScene;

      scene.keepPending('info').expect(ALERT).toBeAbsent();
    });
  });

  it.effect('leaves for the library once its viewer deleted the image', () => {
    return Effect.gen(function* () {
      const scene = yield* resultScene;

      scene
        .loaded('info', finishedResult(ADDRESS))
        .childEmit(
          LibraryViewer,
          LibraryViewerEvents.DeletedImage({
            emptiedGroup: true,
          }),
        )
        .emitted(ResultPageEvents.RequestedLibrary());
    });
  });

  it.effect('shows why the result could not load, and reports the failure of its lookup', () => {
    return Effect.gen(function* () {
      const scene = yield* resultScene;

      scene
        .loadFailed(
          'info',
          NotFoundError.make({
            message: 'Generation not found',
          }),
        )
        .emitted(
          ResultPageEvents.FailedLookup({
            failure: 'NotFoundError',
          }),
        )
        .expect(ALERT)
        .toHaveText('Generation not found');
    });
  });
});
