import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ByteSize, Effect, Option, pipe, String } from 'effect';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * The longest entry the kit reads whole: 64 KiB of one-byte characters.
 */
const LONGEST = pipe('x', String.repeat(ByteSize.toNumberUnsafe(ByteSize.kibibytes(64))));

layer(SESSION_STATE_LAYER)('SessionState entry size', (it) => {
  it.effect('reads an entry as long as the file is, an empty one as empty text and a larger one than 64 KiB cut there', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const sessionState = yield* SessionState;

      const call = {
        cwd: root,
        sessionId: SessionIdSchema.make('session-1'),
      };

      yield* sessionState.write(call, 'stop/empty', '');
      yield* sessionState.write(call, 'stop/short', 'fingerprint');
      yield* sessionState.write(call, 'stop/long', `${LONGEST}cut`);

      const read = yield* Effect.forEach(
        ['stop/empty', 'stop/short', 'stop/long'],
        (name) => {
          return sessionState.read(call, name);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(read, [Option.some(''), Option.some('fingerprint'), Option.some(LONGEST)]);
    }).pipe(withEnvironment({}));
  });
});
