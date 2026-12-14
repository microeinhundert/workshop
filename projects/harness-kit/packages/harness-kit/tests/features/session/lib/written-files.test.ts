import { assert, layer } from '@effect/vitest';
import { Effect, Option, PlatformError } from 'effect';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { recordWrites, sessionWrites } from '#src/features/session/lib/written-files.ts';
import { inMemorySessionState } from '#src/features/testing/api/in-memory-session-state.ts';

/**
 * A call of one session.
 */
const CALL = {
  cwd: '/work',
  sessionId: SessionIdSchema.make('session'),
};

/**
 * Runs an effect on the session state it has, whose every write of an entry fails.
 */
const withFailingWrites = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.provideServiceEffect(
    effect,
    SessionState,
    SessionState.useSync((sessionState) => {
      return SessionState.of({
        ...sessionState,
        write: () => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'Unknown',
              method: 'writeFileString',
              module: 'FileSystem',
            }),
          );
        },
      });
    }),
  );
};

layer(inMemorySessionState([]), {
  buildPerTest: true,
})('The record of the files a session wrote', (it) => {
  it.effect('begins with the first files recorded, and lists them', () => {
    return Effect.gen(function* () {
      const before = yield* sessionWrites(CALL);
      yield* recordWrites(CALL, ['/work/a.txt']);
      const after = yield* sessionWrites(CALL);

      assert.deepStrictEqual(before, Option.none());
      assert.deepStrictEqual(after, Option.some(['/work/a.txt']));
    });
  });

  it.effect('has not begun where the files of its first call could not be recorded', () => {
    return Effect.gen(function* () {
      yield* recordWrites(CALL, ['/work/a.txt']).pipe(withFailingWrites, Effect.ignore);
      const written = yield* sessionWrites(CALL);

      assert.deepStrictEqual(written, Option.none());
    });
  });
});
