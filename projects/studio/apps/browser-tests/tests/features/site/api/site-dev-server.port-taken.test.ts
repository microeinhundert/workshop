import { assert, describe, it } from '@effect/vitest';
import { Effect, Number, Option, Ref } from 'effect';

import { failedOnTakenPort, retryingTakenPort } from '#src/features/site/api/taken-port-retry.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * The failure of a dev server that Vite stopped because its port was taken.
 */
const TAKEN = "The Site's dev server did not start: it exited.\n\nError: Port 41757 is already in use";

/**
 * The failure of a dev server that exited for another reason.
 */
const OTHER = "The Site's dev server did not start: it exited.\n\nD1_ERROR";

/**
 * A start that fails with `failure` on every port in `taken` and starts on any other, recording the ports it was
 * tried on and the attempts whose scope closed.
 */
const fakeStart = Effect.fnUntraced(function* (taken: readonly number[], failure: string) {
  const tried = yield* Ref.make<readonly number[]>([]);
  const closed = yield* Ref.make<readonly number[]>([]);

  /**
   * Records the port and its scope's closing, then fails or succeeds with the port.
   */
  const start = Effect.fnUntraced(function* (port: number) {
    yield* Ref.update(tried, (ports) => {
      return [...ports, port];
    });
    yield* Effect.addFinalizer(() => {
      return Ref.update(closed, (ports) => {
        return [...ports, port];
      });
    });

    if (taken.includes(port)) {
      return yield* ToolFailed.make({
        message: failure,
        output: '',
      });
    }

    return port;
  });

  return {
    closed,
    start,
    tried,
  };
});

/**
 * Hands out the ports one after the other.
 */
const picking = Effect.fnUntraced(function* (ports: readonly number[]) {
  const next = yield* Ref.make(0);

  return {
    repick: Ref.getAndUpdate(next, Number.increment).pipe(
      Effect.map((index) => {
        return ports[index] ?? 0;
      }),
    ),
  };
});

describe("The Site's dev server finding its picked port taken", () => {
  it('recognizes the exit of Vite on a taken port and no other', () => {
    assert.isTrue(
      failedOnTakenPort({
        message: TAKEN,
      }),
    );
    assert.isFalse(
      failedOnTakenPort({
        message: OTHER,
      }),
    );
  });

  it.effect('starts again on a fresh port, and closes the failed attempt first', () => {
    return Effect.gen(function* () {
      const { closed, start, tried } = yield* fakeStart([1000], TAKEN);
      const { repick } = yield* picking([2000]);

      const port = yield* retryingTakenPort({
        port: 1000,
        repick: Option.some(repick),
        start,
      });

      const attempts = yield* Ref.get(tried);
      const closedAttempts = yield* Ref.get(closed);

      assert.strictEqual(port, 2000);
      assert.deepStrictEqual(attempts, [1000, 2000]);
      assert.deepStrictEqual(closedAttempts, [1000]);
    });
  });

  it.effect('gives up with the failure after a bounded number of attempts', () => {
    return Effect.gen(function* () {
      const { start, tried } = yield* fakeStart([1, 2, 3, 4, 5, 6, 7], TAKEN);
      const { repick } = yield* picking([2, 3, 4, 5, 6, 7]);

      const failure = yield* Effect.flip(
        retryingTakenPort({
          port: 1,
          repick: Option.some(repick),
          start,
        }),
      );

      const attempts = yield* Ref.get(tried);

      assert.include(failure.message, 'is already in use');
      assert.strictEqual(attempts.length, 5);
    });
  });

  it.effect('does not retry another exit of the dev server', () => {
    return Effect.gen(function* () {
      const { start, tried } = yield* fakeStart([1000], OTHER);
      const { repick } = yield* picking([2000]);

      const failure = yield* Effect.flip(
        retryingTakenPort({
          port: 1000,
          repick: Option.some(repick),
          start,
        }),
      );

      const attempts = yield* Ref.get(tried);

      assert.include(failure.message, 'D1_ERROR');
      assert.deepStrictEqual(attempts, [1000]);
    });
  });

  it.effect('does not replace a port the caller chose', () => {
    return Effect.gen(function* () {
      const { start, tried } = yield* fakeStart([1000], TAKEN);

      yield* Effect.flip(
        retryingTakenPort({
          port: 1000,
          repick: Option.none<Effect.Effect<number>>(),
          start,
        }),
      );
      const attempts = yield* Ref.get(tried);

      assert.deepStrictEqual(attempts, [1000]);
    });
  });
});
