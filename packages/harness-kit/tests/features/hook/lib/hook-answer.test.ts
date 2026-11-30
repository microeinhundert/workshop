import { assert, describe, it } from '@effect/vitest';
import { Effect, PlatformError, Sink, Stdio, Stream } from 'effect';

import { answerHook } from '#src/features/hook/lib/hook-answer.ts';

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

describe('Hook answer', () => {
  it.effect('fails with the reason when its standard input cannot be read', () => {
    return Effect.gen(function* () {
      const failure = yield* answerHook('PreToolUse').pipe(Effect.provideService(Stdio.Stdio, unreadableStdio), Effect.flip);

      assert.include(failure.message, 'its standard input could not be read');
    });
  });
});
