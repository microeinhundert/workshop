import { Head } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { ResultPageEvents, ResultPageMessage } from '#src/features/results/ui/result-page/result-page-messages.ts';
import { ResultPageNoDeps } from '#src/features/results/ui/result-page/result-page.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';

/**
 * The result the page addresses.
 */
const ADDRESS = generationRef('draft', 'result');

/**
 * The page's props, addressing {@link ADDRESS}.
 */
const PAGE = {
  address: ADDRESS,
};

describe('Result page', () => {
  it.effect('titles itself Image', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(Story.head(ResultPageNoDeps, {}, PAGE), [Head.title('Image')]);
    });
  });

  it.effect('reports nothing once its result loaded', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ResultPageNoDeps, PAGE);

      story.loaded('info', finishedResult(ADDRESS)).send(ResultPageMessage.ChangedResult()).expectNone();
    });
  });

  it.effect('reports the Studio failure its lookup ended with', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ResultPageNoDeps, PAGE);

      story
        .loadFailed(
          'info',
          OperationError.make({
            message: 'Studio could not load the image',
          }),
        )
        .emitted(
          ResultPageEvents.FailedLookupResult({
            failure: 'OperationError',
          }),
        );
    });
  });

  it.effect('asks to leave for the library once its image is deleted', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ResultPageNoDeps, PAGE);

      story.loaded('info', finishedResult(ADDRESS)).send(ResultPageMessage.ChangedResult()).send(ResultPageMessage.DeletedImage()).emitted(ResultPageEvents.RequestedLibrary());
    });
  });
});
