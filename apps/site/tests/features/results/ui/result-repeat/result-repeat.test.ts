// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { BUSY, IDLE } from '@studio/ui/lib/mutation-progress.ts';
import { Effect, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { RepeatProgress } from '#src/features/results/model/repeat-display.ts';
import { ResultRepeat } from '#src/features/results/ui/result-repeat/result-repeat.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The detail page of the finished repeat.
 */
const REPEAT_PAGE = '/results/draft/repeat';

/**
 * A repeat that is ready.
 */
const READY: RepeatProgress = AsyncResult.success({
  draftId: DraftIdSchema.make('draft'),
  polling: {
    continuePolling: false,
  },
  requestId: RequestIdSchema.make('repeat'),
  resolution: '2k',
  result: {
    available: true,
    downloadUrl: '/download/draft/repeat',
    mime: 'image/png',
    size: 2_097_152,
    viewUrl: REPEAT_PAGE,
  },
  status: 'Ready',
});

/**
 * Whether a repeat is submitting, and whether one is ready.
 */
const RepeatHostProps = Schema.Struct({
  isReady: Schema.Boolean,
  isSubmitting: Schema.Boolean,
});

/**
 * The message the control sends when it is pressed.
 */
const RepeatHostMessage = UiSchema.TaggedEnum({
  ClickedRepeat: {},
});

/**
 * A component that draws the repeat control and counts its presses.
 */
const RepeatHost = Html.component({
  message: RepeatHostMessage,
  model: Schema.Struct({
    presses: Schema.Finite,
  }),
  name: 'RepeatHost',
  props: RepeatHostProps,
}).make({
  init: () => {
    return {
      presses: 0,
    };
  },
  update: {
    ClickedRepeat: ($) => {
      return $.evolve({
        presses: (presses) => {
          return presses + 1;
        },
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      h.p.children(`Pressed ${model.presses} times`),
      ResultRepeat(
        h,
        {
          progress: h.props.isReady ? Option.some(READY) : Option.none(),
          submission: h.props.isSubmitting ? BUSY : IDLE,
        },
        RepeatHostMessage.ClickedRepeat(),
      ),
    );
  },
});

/**
 * Nothing submitted and nothing ready.
 */
const IDLE_PROPS = {
  isReady: false,
  isSubmitting: false,
};

layer(TestHost.layer())('Result repeat', (it) => {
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

  it.effect('disables the button while a repeat submits, and links to the repeat once it is ready', () => {
    return Effect.gen(function* () {
      const submitting = yield* ssr(RepeatHost, {
        isReady: false,
        isSubmitting: true,
      });

      const ready = yield* ssr(RepeatHost, {
        isReady: true,
        isSubmitting: false,
      });

      assert.isTrue(submitting.container.querySelector<HTMLButtonElement>('#repeat')?.disabled);
      assert.strictEqual(submitting.container.querySelector('#repeat-notice')?.textContent, 'Submitting a repeat. It is a new paid image.');
      assert.strictEqual(ready.container.querySelector('#repeat-notice')?.textContent, 'The repeat is ready.');
      assert.strictEqual(ready.container.querySelector('#repeat-link')?.getAttribute('href'), REPEAT_PAGE);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(RepeatHost, {
        isReady: true,
        isSubmitting: false,
      });

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
