import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Exit, Fiber, Function, Ref } from 'effect';

import { preferTapCause } from '#src/app/lint/prefer-tap-cause.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * A way to run one effect on the failure of another and hand the failure on.
 */
interface Tap {
  readonly name: string;
  readonly tapped: (run: Effect.Effect<never, string>, release: Effect.Effect<void>) => Effect.Effect<never, string>;
}

/**
 * The branch the rule reports, then the forms its message names.
 */
const TAPS: readonly Tap[] = [
  {
    name: 'branch',
    tapped: Effect.fnUntraced(function* (run, release) {
      const ran = yield* Effect.exit(run);

      // oxlint-disable-next-line house/prefer-tap-cause -- the reported form itself, set beside its rewrites.
      if (Exit.isFailure(ran)) {
        yield* release;
      }

      return yield* ran;
    }),
  },
  {
    name: 'tapCause',
    tapped: (run, release) => {
      return Effect.tapCause(run, Function.constant(release));
    },
  },
  {
    name: 'tapError',
    tapped: (run, release) => {
      return Effect.tapError(run, Function.constant(release));
    },
  },
  {
    name: 'onError',
    tapped: (run, release) => {
      return Effect.onError(run, Function.constant(release));
    },
  },
];

/**
 * The names of the taps that ran their effect on a run, which is interrupted where it has not ended by itself.
 */
const releasedOn = Effect.fnUntraced(function* (run: Effect.Effect<never, string>) {
  const released = yield* Ref.make(Array.empty<string>());

  yield* Effect.forEach(
    TAPS,
    Effect.fnUntraced(function* ({ name, tapped }) {
      const fiber = yield* Effect.forkChild(tapped(run, Ref.update(released, Array.append(name))));

      yield* Effect.yieldNow;
      yield* Fiber.interrupt(fiber);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );

  return yield* Ref.get(released);
});

describe('the rewrites house/prefer-tap-cause names', () => {
  it.effect('run on a typed failure, as the branch does', () => {
    return Effect.gen(function* () {
      const released = yield* releasedOn(Effect.fail('refused'));

      assert.deepStrictEqual(released, ['branch', 'tapCause', 'tapError', 'onError']);
    });
  });

  it.effect('run on a defect as the branch does, but for tapError, which the message keeps to typed failures', () => {
    return Effect.gen(function* () {
      const released = yield* releasedOn(Effect.die('boom'));

      assert.deepStrictEqual(released, ['branch', 'tapCause', 'onError']);
      assert.include(messageOf(preferTapCause, 'handBuilt'), 'which `Effect.tapCause` does');
      assert.include(messageOf(preferTapCause, 'handBuilt'), '`Effect.tapErrorTag` run for a typed failure alone');
    });
  });

  it.effect('pass over an interruption, as the branch does, but for onError, which the message names for a cleanup', () => {
    return Effect.gen(function* () {
      const released = yield* releasedOn(Effect.never);

      assert.deepStrictEqual(released, ['onError']);
      assert.include(messageOf(preferTapCause, 'handBuilt'), 'A cleanup that an interruption must run too is `Effect.onError`');
    });
  });
});
