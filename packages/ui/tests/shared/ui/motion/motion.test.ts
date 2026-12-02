// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect, MutableRef, Stream } from 'effect';

import { type AnimateArgs, Motion } from '#src/shared/ui/motion/motion.ts';
import { ENTERING } from '#tests/helpers/motion-fixtures.ts';
import { type Played, recordingElement } from '#tests/helpers/recording-element.ts';

/**
 * The motion of an element rising into place.
 */
const RISE: Played = {
  fill: 'auto',
  keyframes: {
    opacity: [0, 1],
    transform: ['translateY(12px)', 'none'],
  },
};

/**
 * The motion of an element shrinking out, holding its last frame until it is removed.
 */
const SHRINK: Played = {
  fill: 'forwards',
  keyframes: {
    opacity: [1, 0],
    transform: ['none', 'scale(0.94)'],
  },
};

layer(TestHost.layer())('Motion', (it) => {
  it.effect('lets an element rise in, follow its layout and shrink out, in that order', () => {
    return Effect.gen(function* () {
      const place = MutableRef.make({
        left: 0,
        top: 0,
      });

      const { node, played } = recordingElement(
        {
          isReduced: false,
        },
        place,
      );

      const moved = Stream.fromIterable([ENTERING, ENTERING]).pipe(
        Stream.tap(() => {
          return Effect.sync(() => {
            MutableRef.set(place, {
              left: 10,
              top: 40,
            });
          });
        }),
        Stream.concat(
          Stream.make({
            ...ENTERING,
            isLeaving: true,
          }),
        ),
      );

      yield* Effect.scoped(Motion.follow(node, ENTERING, moved));

      assert.deepStrictEqual(MutableRef.get(played), [
        RISE,
        {
          fill: 'auto',
          keyframes: {
            transform: ['translate(-10px, -40px)', 'none'],
          },
        },
        SHRINK,
      ]);
    });
  });

  it.effect('leaves an element that was already on the page where it is', () => {
    return Effect.gen(function* () {
      const { node, played } = recordingElement({
        isReduced: false,
      });

      const settled: AnimateArgs = {
        ...ENTERING,
        enter: 'none',
      };

      yield* Effect.scoped(
        Motion.follow(
          node,
          settled,
          Stream.make(settled, {
            ...settled,
            isLeaving: true,
          }),
        ),
      );

      assert.deepStrictEqual(MutableRef.get(played), [SHRINK]);
    });
  });

  it.effect('plays nothing and ends the exit at once when the person asks to reduce motion', () => {
    return Effect.gen(function* () {
      const { node, played } = recordingElement({
        isReduced: true,
      });

      yield* Effect.scoped(
        Motion.follow(
          node,
          ENTERING,
          Stream.make(ENTERING, {
            ...ENTERING,
            isLeaving: true,
          }),
        ),
      );

      assert.deepStrictEqual(MutableRef.get(played), []);
    });
  });

  it.effect('passes every accessibility check, adding nothing to what it moves', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.onMount(Motion.EnterPage()).children(h.main.children(h.h1.children('Library')));
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
      assert.strictEqual(view.querySelector('div')?.outerHTML, '<div><main><h1>Library</h1></main></div>');
    });
  });
});
