import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { structuredLogs } from '@microeinhundert/test-kit';
import { Array, Clock, Console, Context, Effect, Function, Layer, ManagedRuntime } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { REQUEST_END_WAIT, requestEndings } from '#src/app/worker.ts';

/**
 * A runtime on the services of the running test, a test clock and a test console, which the waits for the end of a
 * request run on.
 */
const testRuntime = Effect.gen(function* () {
  const context = yield* Effect.map(Effect.context(), Context.pick(Clock.Clock, Console.Console));

  return yield* Effect.acquireRelease(
    Effect.sync(() => {
      return ManagedRuntime.make(Layer.merge(Layer.succeedContext(context), structuredLogs));
    }),
    (runtime) => {
      return runtime.disposeEffect;
    },
  );
});

describe('The wait for the end of a request', () => {
  it.effect('logs a warning when the request has not ended after the longest wait', () => {
    return Effect.gen(function* () {
      const runtime = yield* testRuntime;
      const ending = requestEndings(runtime)();
      const waiting = ending.whenEnded();

      yield* TestClock.adjust(REQUEST_END_WAIT);
      yield* Effect.promise(Function.constant(waiting));

      const lines = yield* TestConsole.logLines;

      assertSome(Array.last(lines), {
        annotations: {},
        message: 'request_end_wait_expired',
      });
    });
  });

  it.effect('logs nothing when the request ended in time', () => {
    return Effect.gen(function* () {
      const runtime = yield* testRuntime;
      const ending = requestEndings(runtime)();
      const waiting = ending.whenEnded();

      yield* Effect.promise(() => {
        return runtime.runPromise(ending.end);
      });

      yield* Effect.promise(Function.constant(waiting));

      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, []);
    });
  });
});
