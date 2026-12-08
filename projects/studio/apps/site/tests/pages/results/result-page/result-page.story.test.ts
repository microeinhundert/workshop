import { Component, Head, Query } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { resolvedZone, ResultPageEvents, ResultPageMessage } from '#src/pages/results/result-page/result-page-messages.ts';
import { ResultPageNoDeps, RetryResult } from '#src/pages/results/result-page/result-page.ts';
import { VIEWER_ZONE_SUBSCRIPTION } from '#src/shared/client/viewer-zone.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';
import { NEW_YORK } from '#tests/helpers/viewer-zone.ts';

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

/**
 * The failure of the lookup, which the page reports.
 */
const FAILURE = OperationError.make({
  message: 'Studio could not load the image',
});

/**
 * What the page reports of {@link FAILURE}.
 */
const FAILED_LOOKUP = ResultPageEvents.FailedLookup({
  failure: 'OperationError',
});

describe('Result page', () => {
  it.effect('issues nothing on "Try again" while the failed result loads again', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ResultPageNoDeps, PAGE);

      story
        .loadFailed('info', FAILURE, {
          waiting: true,
        })
        .emitted(FAILED_LOOKUP)
        .send(ResultPageMessage.ClickedRetry());

      assert.deepStrictEqual(story.pending, []);
    });
  });

  it.effect('loads again the entry of its result once the failed result settled', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ResultPageNoDeps, PAGE);
      const retry = RetryResult.make(ADDRESS);

      story.loadFailed('info', FAILURE).emitted(FAILED_LOOKUP).send(ResultPageMessage.ClickedRetry()).expectExact(retry).resolve(RetryResult, Component.noop);

      assert.isTrue(Query.invalidatesEntry(retry, ResultInfo, ADDRESS));
    });
  });

  it.effect('titles itself Image', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(
        Story.head(
          ResultPageNoDeps,
          {
            zone: Option.none(),
          },
          PAGE,
        ),
        [Head.title('Image')],
      );
    });
  });

  it.effect('keeps the viewer’s time zone once the browser tells it', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ResultPageNoDeps, PAGE);

      story.keepPending('info').subscription(VIEWER_ZONE_SUBSCRIPTION, resolvedZone(NEW_YORK));

      assert.deepStrictEqual(story.model.zone, Option.some(NEW_YORK));
    });
  });

  it.effect('reports nothing once its result loaded', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ResultPageNoDeps, PAGE);

      story.loaded('info', finishedResult(ADDRESS)).expectNone();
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
          ResultPageEvents.FailedLookup({
            failure: 'OperationError',
          }),
        );
    });
  });

  it.effect('asks to leave for the library once its image is deleted', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ResultPageNoDeps, PAGE);

      story.loaded('info', finishedResult(ADDRESS)).send(ResultPageMessage.DeletedImageViewer()).emitted(ResultPageEvents.RequestedLibrary());
    });
  });
});
