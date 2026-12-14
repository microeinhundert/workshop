// @vitest-environment happy-dom

import { Component, Query } from '@effect/ui';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { ResultDetailsEvents } from '#src/features/results/ui/result-details/result-details-messages.ts';
import { RetryResultInfo, ResultDetailsNoDeps } from '#src/features/results/ui/result-details/result-details.ts';
import { BUSY } from '#src/shared/model/mutation-progress.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { CITING_ADDRESS, CITING_RESULT } from '#tests/helpers/citing-result.ts';
import { detailsProps, IDLE_PROPS } from '#tests/helpers/result-details-fixtures.ts';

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

describe('Image details scene', () => {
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
        .resolve(RetryResultInfo, Component.noop);

      assert.isTrue(Query.invalidatesEntry(RetryResultInfo.make(CITING_ADDRESS), ResultInfo, CITING_ADDRESS));
    });
  });

  it.effect('keeps the details it held, with their download, when loading them again fails', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ResultDetailsNoDeps, IDLE_PROPS);

      scene
        .loaded('info', CITING_RESULT)
        .loadFailed(
          'info',
          OperationError.make({
            message: 'Studio could not load the image',
          }),
        )
        .expect(DOWNLOAD)
        .toHaveAttribute('href', CITING_RESULT.downloadUrl)
        .expect(Locator.attr('id', 'details-retry'))
        .toBeAbsent();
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
});
