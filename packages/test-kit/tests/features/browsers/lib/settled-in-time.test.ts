import { assert, describe, it } from '@effect/vitest';
import { Effect, Exit, Result } from 'effect';
import { errors } from 'playwright';

import { settledInTime } from '#src/features/browsers/lib/settled-in-time.ts';

/**
 * A promise that rejects with a value as it is, whatever it is.
 */
const rejectingWith = (cause: unknown) => {
  return Effect.runPromise(Effect.die(cause));
};

describe('settledInTime', () => {
  it.effect('answers true when the wait settles', () => {
    return Effect.gen(function* () {
      const settled = yield* settledInTime(() => {
        return Promise.resolve();
      });

      assert.isTrue(settled);
    });
  });

  it.effect('answers false when Playwright gives up waiting', () => {
    return Effect.gen(function* () {
      const settled = yield* settledInTime(() => {
        return Promise.reject(new errors.TimeoutError('Timeout 3000ms exceeded.'));
      });

      assert.isFalse(settled);
    });
  });

  it.effect('dies with any other rejection, such as a crashed page', () => {
    return Effect.gen(function* () {
      const crash = new Error('Target page, context or browser has been closed');

      const exit = yield* Effect.exit(
        settledInTime(() => {
          return Promise.reject(crash);
        }),
      );

      assert.isTrue(Exit.hasDies(exit));
      assert.deepStrictEqual(Exit.findDefect(exit), Result.succeed(crash));
    });
  });

  it.effect('dies with a rejection that no conversion turns into a text, not with the failure of the conversion', () => {
    return Effect.gen(function* () {
      const rejected: unknown = Object.create(null);

      const exit = yield* Effect.exit(
        settledInTime(() => {
          return rejectingWith(rejected);
        }),
      );

      const defect = Result.getOrThrow(Exit.findDefect(exit));

      assert.isTrue(defect === rejected);
    });
  });

  it.effect('dies with a rejection that refuses to be looked at, not with the failure of the look', () => {
    return Effect.gen(function* () {
      const { proxy, revoke } = Proxy.revocable({}, {});

      revoke();

      const exit = yield* Effect.exit(
        settledInTime(() => {
          return rejectingWith(proxy);
        }),
      );

      const defect = Result.getOrThrow(Exit.findDefect(exit));

      assert.isTrue(defect === proxy);
    });
  });
});
