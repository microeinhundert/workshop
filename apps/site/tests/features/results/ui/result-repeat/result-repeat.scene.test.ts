// @vitest-environment happy-dom

import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { RepeatHost } from '#tests/helpers/result-repeat-fixtures.ts';

/**
 * Nothing submitted and nothing ready.
 */
const IDLE_PROPS = {
  isReady: false,
  isSubmitting: false,
};

describe('Result repeat scene', () => {
  it.effect('offers to repeat the image with nothing to announce, and reports each press', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(RepeatHost, IDLE_PROPS);

      scene
        .expect(Locator.attr('aria-label', 'Repeat this image'))
        .toExist()
        .expect(Locator.attr('id', 'repeat-notice'))
        .toHaveText('')
        .expect(Locator.attr('id', 'repeat-link'))
        .toBeAbsent()
        .click(Locator.attr('id', 'repeat'))
        .expect(Locator.tag('p'))
        .toHaveText('Pressed 1 times');
    });
  });
});
