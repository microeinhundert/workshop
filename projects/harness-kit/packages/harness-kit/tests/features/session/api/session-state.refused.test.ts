import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Effect, FileSystem } from 'effect';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('SessionState, its refusal of an entry', (it) => {
  it.effect.each([
    {
      name: 'repository',
      word: (folder: string) => {
        return `${folder}/repository/.git/harness-kit`;
      },
    },
    {
      name: "it's $(id)",
      word: (folder: string) => {
        return `'${folder}/it'\\''s $(id)/.git/harness-kit'`;
      },
    },
  ])('names the entry to remove as one word of the shell in a folder named $name', ({ name, word }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const elsewhere = yield* temporaryDirectory();
      const root = `${folder}/${name}`;
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;

      yield* fileSystem.makeDirectory(`${root}/.git`, {
        recursive: true,
      });
      yield* fileSystem.writeFileString(`${root}/.git/HEAD`, 'ref: refs/heads/main\n');
      yield* fileSystem.symlink(elsewhere, `${root}/.git/harness-kit`);

      const call = {
        cwd: root,
        sessionId: SessionIdSchema.make('session-1'),
      };

      const failure = yield* Effect.flip(sessionState.write(call, 'stop/lint', 'x'));

      assert.strictEqual(failure._tag, 'StateEntryRefused');
      assert.include(failure.message, `Remove it (rm -r -- ${word(folder)}) and retry`);
    }).pipe(withEnvironment({}));
  });
});
