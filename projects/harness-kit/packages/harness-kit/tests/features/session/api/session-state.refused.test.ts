import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Effect, FileSystem } from 'effect';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The refusal of the session state of a repository of the given name, whose state folder is a link to another one, and
 * the folder the repository lies in.
 */
const refusalIn = Effect.fnUntraced(function* (name: string) {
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

  return {
    failure,
    folder,
  };
});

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
    {
      name: '👩\u200D💻',
      word: (folder: string) => {
        return `'${folder}/👩\u200D💻/.git/harness-kit'`;
      },
    },
  ])('names the entry to remove as one word of the shell in a folder named $name', ({ name, word }) => {
    return Effect.gen(function* () {
      const { failure, folder } = yield* refusalIn(name);

      assert.strictEqual(failure._tag, 'StateEntryRefused');
      assert.include(failure.message, `Remove it (rm -r -- ${word(folder)}) and retry`);
    }).pipe(withEnvironment({}));
  });

  it.effect.each([
    {
      name: 'a\nb',
      what: 'a line feed',
    },
    {
      name: 'a\u202Eb',
      what: 'a change of direction',
    },
  ])('prints no command for an entry below a folder with $what in its name, but the folder above it and how to read what is in there', ({ name }) => {
    return Effect.gen(function* () {
      const { failure, folder } = yield* refusalIn(name);

      assert.include(failure.message, `the session state entry ${folder}/a\uFFFDb/.git/harness-kit: `);
      assert.include(failure.message, `Its path holds characters that cannot be printed, so no command here can name it: remove it by hand below ${folder}, where \`ls -b ${folder}\` shows how each name is written, and retry`);
      assert.notInclude(failure.message, 'rm -r');
    }).pipe(withEnvironment({}));
  });
});
