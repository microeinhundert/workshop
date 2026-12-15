import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { ByteSize, Effect, Layer, Option, pipe, String } from 'effect';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { inMemorySessionState } from '#src/features/testing/api/in-memory-session-state.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The longest entry the kit reads whole: 64 KiB of one-byte characters.
 */
const LONGEST = pipe('x', String.repeat(ByteSize.toNumberUnsafe(ByteSize.kibibytes(64))));

/**
 * What the session state reads back of an empty entry, a short one and one longer than the bound, written under a
 * session of the given working copy.
 */
const readBack = Effect.fnUntraced(function* (cwd: string) {
  const sessionState = yield* SessionState;

  const call = {
    cwd,
    sessionId: SessionIdSchema.make('session-1'),
  };

  yield* sessionState.write(call, 'stop/empty', '');
  yield* sessionState.write(call, 'stop/short', 'fingerprint');
  yield* sessionState.write(call, 'stop/long', `${LONGEST}cut`);

  const listed = yield* sessionState.list(call, 'stop');

  const read = yield* Effect.forEach(
    ['stop/empty', 'stop/short', 'stop/long'],
    (name) => {
      return sessionState.read(call, name);
    },
    {
      concurrency: 1,
    },
  );

  return {
    listedLongest: listed.includes(LONGEST),
    listedUncut: listed.includes(`${LONGEST}cut`),
    read,
  };
});

/**
 * What both session states read back: an entry as long as it was written, an empty one as empty text and a longer one
 * than 64 KiB cut there.
 */
const EXPECTED = {
  listedLongest: true,
  listedUncut: false,
  read: [Option.some(''), Option.some('fingerprint'), Option.some(LONGEST)],
};

layer(SESSION_STATE_LAYER)('SessionState entry size on the file system', (it) => {
  it.effect('reads an entry as long as the file is, an empty one as empty text and a larger one than 64 KiB cut there', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      assert.deepStrictEqual(yield* readBack(root), EXPECTED);
    }).pipe(withEnvironment({}));
  });
});

layer(Layer.fresh(inMemorySessionState([])))('SessionState entry size in memory', (it) => {
  it.effect('reads an entry as long as it was written, an empty one as empty text and a larger one than 64 KiB cut there', () => {
    return Effect.gen(function* () {
      assert.deepStrictEqual(yield* readBack('/memory/project'), EXPECTED);
    });
  });
});
