import { assert, describe, it } from '@effect/vitest';
import { Effect, Fiber, PlatformError, Sink, Stdio, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { answerHook } from '#src/features/hook/lib/hook-answer.ts';
import { HOOK_INPUT_DEADLINE } from '#src/shared/lib/hook-input.ts';

/**
 * The standard I/O of a hook process whose standard input cannot be read.
 */
const unreadableStdio = Stdio.make({
  args: Effect.succeed([]),
  stderr: () => {
    return Sink.drain;
  },
  stdin: Stream.fail(
    PlatformError.badArgument({
      description: 'stdin closed',
      method: 'read',
      module: 'Stdio',
    }),
  ),
  stdout: () => {
    return Sink.drain;
  },
});

/**
 * The standard I/O of a hook process whose standard input never closes.
 */
const openStdio = Stdio.make({
  args: Effect.succeed([]),
  stderr: () => {
    return Sink.drain;
  },
  stdin: Stream.never,
  stdout: () => {
    return Sink.drain;
  },
});

describe('Hook answer', () => {
  it.effect('fails closed when its standard input is still open at the deadline', () => {
    return Effect.gen(function* () {
      const answer = yield* answerHook('PreToolUse').pipe(Effect.provideService(Stdio.Stdio, openStdio), Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(HOOK_INPUT_DEADLINE);

      const failure = yield* Fiber.join(answer);
      assert.include(failure.message, 'its standard input was still open after 5s');
    });
  });

  it.effect('fails with the reason when its standard input cannot be read', () => {
    return Effect.gen(function* () {
      const failure = yield* answerHook('PreToolUse').pipe(Effect.provideService(Stdio.Stdio, unreadableStdio), Effect.flip);

      assert.include(failure.message, 'its standard input could not be read');
    });
  });
});
