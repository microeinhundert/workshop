import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Effect, Fiber, Function, MutableRef, Option, Stream } from 'effect';

import { type AnimateArgs, Motion, type MovingNode } from '#src/shared/ui/motion/motion.ts';
import { recordingElement } from '#tests/helpers/recording-element.ts';

/**
 * The args of an element that was already on the page: it enters not at all, at its first slot.
 */
const SETTLED: AnimateArgs = {
  enter: 'none',
  isLeaving: false,
  layout: '0',
};

/**
 * The changes that make a settled element leave.
 */
const leavingChanges = () => {
  return Stream.make({
    ...SETTLED,
    isLeaving: true,
  });
};

layer(TestHost.layer())('Motion cut short', (it) => {
  it.effect('cancels an exit whose wait is interrupted', () => {
    return Effect.gen(function* () {
      const { cancelled, node } = recordingElement({
        isEndless: true,
        isReduced: false,
      });

      const leaving = yield* Effect.forkChild(Motion.follow(node, SETTLED, leavingChanges()), {
        startImmediately: true,
      });

      yield* Fiber.interrupt(leaving);

      assert.strictEqual(MutableRef.get(cancelled), 1);
    });
  });

  it.effect('cancels an exit interrupted as it starts, before its wait begins', () => {
    return Effect.gen(function* () {
      const { cancelled, node } = recordingElement({
        isEndless: true,
        isReduced: false,
      });

      const leavingFiber = MutableRef.make(Option.none<Fiber.Fiber<void>>());

      const interrupting: MovingNode = {
        ...node,
        animate: (keyframes, timing) => {
          const animation = node.animate(keyframes, timing);

          Option.match(MutableRef.get(leavingFiber), {
            onNone: Function.constVoid,
            onSome: (fiber) => {
              // Interrupts without waiting: `animate` runs inside the exit's uninterruptible acquire, where waiting on
              // the fiber never ends.
              fiber.interruptUnsafe();
            },
          });

          return animation;
        },
      };

      const leaving = yield* Effect.forkChild(Motion.follow(interrupting, SETTLED, leavingChanges()));

      MutableRef.set(leavingFiber, Option.some(leaving));

      yield* Fiber.await(leaving);

      assert.strictEqual(MutableRef.get(cancelled), 1);
    });
  });
});
