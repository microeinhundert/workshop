// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, describe, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Duration, Effect, Option, pipe } from 'effect';

import { PreviewImageFallback } from '#src/shared/ui/preview-image/preview-image-fallback.ts';
import { savedPreview } from '#src/shared/ui/preview-image/preview-image-state.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.ts';
import { retryDelay } from '#src/shared/ui/preview-image/retry-delay.ts';
import { summer } from '#tests/helpers/preview-image-fixtures.ts';

describe('Preview image', () => {
  layer(TestHost.layer())('accessibility', (it) => {
    it.effect('passes every accessibility check as an image and as a labelled fallback', () => {
      return Effect.gen(function* () {
        const view = yield* renderedView((h) => {
          return h.main.children(
            PreviewImage(h, {
              props: summer('labelled'),
            }),
            PreviewImageFallback(h, {
              props: {
                class: undefined,
                isLabelled: true,
              },
            }),
          );
        });

        const violations = yield* accessibilityViolations(view);

        assert.deepStrictEqual(violations, []);
      });
    });
  });

  layer(TestHost.layer())('retries', (it) => {
    it('pause a second, then half as long again each time, eight times', () => {
      const pauses = pipe(
        Array.range(0, 8),
        Array.map((retries) => {
          return Option.map(retryDelay(retries), Duration.toMillis);
        }),
      );

      assert.deepStrictEqual(pauses, [Option.some(1000), Option.some(1500), Option.some(2250), Option.some(3375), Option.some(5062.5), Option.some(7593.75), Option.some(11_390.625), Option.some(17_085.9375), Option.none()]);
    });

    it('keeps no pause before a retry in a history entry, so a preview restored after Back loads its image again', () => {
      const saved = [
        savedPreview({
          phase: 'retrying',
          retries: 2,
        }),
        savedPreview({
          phase: 'failed',
          retries: 8,
        }),
      ];

      assert.deepStrictEqual(saved, [
        {
          phase: 'loading',
          retries: 2,
        },
        {
          phase: 'failed',
          retries: 8,
        },
      ]);
    });
  });
});
