// @vitest-environment happy-dom
import { Component, Query } from '@effect/ui';
import { HtmlLocator, HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { BUSY, IDLE, type MutationProgress } from '@studio/ui/lib/mutation-progress.ts';
import { Array, Effect, Option, Stream } from 'effect';

import { GenerationProgress } from '#src/features/generations/client/progress-queries.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { RefetchResultInfo, ResultDetailsEvents, ResultDetailsNoDeps } from '#src/features/results/ui/result-details/result-details.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { CITING_ADDRESS, CITING_RESULT } from '#tests/helpers/citing-result.ts';

/**
 * The props of the details of {@link CITING_ADDRESS} while a repeat of it is in `submission`, before any repeat was
 * submitted.
 */
const detailsProps = (submission: MutationProgress) => {
  return {
    address: CITING_ADDRESS,
    repeat: {
      repeated: Option.none(),
      submission,
    },
  };
};

/**
 * The details of {@link CITING_ADDRESS} with nothing submitted.
 */
const IDLE_PROPS = detailsProps(IDLE);

/**
 * The loading announcement of the details.
 */
const STATUS = HtmlLocator.role('status');

/**
 * The region marked busy while the details load.
 */
const BUSY_REGION = Locator.attr('aria-busy', 'true');

/**
 * The download of the image.
 */
const DOWNLOAD = Locator.attr('id', 'download');

/**
 * The details of {@link CITING_ADDRESS} with their query answered by `fetch`, for a server render.
 */
const detailsAnswering = (fetch: Effect.Effect<typeof ResultInfoSchema.Type, OperationError>) => {
  return ResultDetailsNoDeps.pipe(
    Component.provide([
      ResultInfo.toLayer(
        Effect.succeed(() => {
          return fetch;
        }),
      ),
      GenerationProgress.toLayer(
        Effect.succeed(() => {
          return Stream.never;
        }),
      ),
      RefetchResultInfo.layer,
    ]),
  );
};

layer(TestHost.layer())('Image details', (it) => {
  it.effect('announces the loading details over their stand-in, inert and without a download', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ResultDetailsNoDeps, IDLE_PROPS);

      scene.keepPending('info').expect(STATUS).toHaveText('Loading…').expect(BUSY_REGION).toExist().expect(Locator.attr('inert')).toExist().expect(DOWNLOAD).toBeAbsent();
    });
  });

  it.effect('offers the download and a repeat above the facts, the prompt, the references and the layout', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ResultDetailsNoDeps, IDLE_PROPS);

      scene
        .loaded('info', CITING_RESULT)
        .expect(DOWNLOAD)
        .toHaveAttribute('href', CITING_RESULT.downloadUrl)
        .expect(DOWNLOAD)
        .toHaveText('Download PNG')
        .expect(Locator.attr('id', 'repeat'))
        .toHaveText('Repeat')
        .expect(BUSY_REGION)
        .toBeAbsent()
        .expect(Locator.attr('aria-labelledby'))
        .toHaveCount(4)
        .expect(Locator.attr('href', '#layout-jacket_1'))
        .toExist();
    });
  });

  it.effect('shows why the details could not be loaded and loads them again on request', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ResultDetailsNoDeps, IDLE_PROPS);

      scene
        .loadFailed(
          'info',
          OperationError.make({
            message: 'Studio could not load the image',
          }),
        )
        .expect(Locator.attr('role', 'alert'))
        .toBeAbsent()
        .expect(Locator.text('Studio could not load the image'))
        .toExist()
        .click(Locator.attr('id', 'details-retry'))
        .resolve(RefetchResultInfo, Component.noop);

      assert.isTrue(Query.invalidatesEntry(RefetchResultInfo.make(CITING_ADDRESS), ResultInfo, CITING_ADDRESS));
    });
  });

  it.effect('keeps the failure busy while the details load again, and asks nothing more of a press', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ResultDetailsNoDeps, IDLE_PROPS);

      scene
        .loadFailed(
          'info',
          OperationError.make({
            message: 'Studio could not load the image',
          }),
          {
            waiting: true,
          },
        )
        .expect(Locator.text('Studio could not load the image'))
        .toExist()
        .expect(Locator.attr('aria-busy', 'true'))
        .toExist()
        .click(Locator.attr('id', 'details-retry'))
        .expectNone();
    });
  });

  it.effect('asks for a repeat when pressed, and not while one submits', () => {
    return Effect.gen(function* () {
      const idle = yield* HtmlScene.make(ResultDetailsNoDeps, IDLE_PROPS);
      const busy = yield* HtmlScene.make(ResultDetailsNoDeps, detailsProps(BUSY));

      idle.loaded('info', CITING_RESULT).click(Locator.attr('id', 'repeat')).emitted(ResultDetailsEvents.RequestedRepeat());
      busy.loaded('info', CITING_RESULT).expect(Locator.attr('id', 'repeat')).toHaveAttribute('disabled', '');

      assert.deepStrictEqual(busy.current.emitted, []);
    });
  });

  it.effect('passes every accessibility check, loading and loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(detailsAnswering(Effect.never), IDLE_PROPS);
      const loaded = yield* ssr(detailsAnswering(Effect.succeed(CITING_RESULT)), IDLE_PROPS);

      const sections = Array.map(Array.fromIterable(loaded.container.querySelectorAll('section[aria-labelledby]')), (section) => {
        return section.getAttribute('aria-labelledby');
      });

      assert.deepStrictEqual(sections, ['result-facts-title', 'prompt-title', 'references-title', 'layout-title']);
      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
