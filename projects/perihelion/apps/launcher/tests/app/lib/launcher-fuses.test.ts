import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { pathToFuseFile } from '@electron/fuses';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path } from 'effect';

import { setFuses } from '#src/app/lib/launcher-fuses.ts';
import { EXPECTED_FUSES, fusesOf, KNOWN_FUSES, programText } from '#tests/helpers/electron-fuses.ts';
import { electronPath } from '#tests/helpers/electron.ts';

/**
 * The path of a program with the text, in a folder of its own.
 */
const programOf = Effect.fnUntraced(function* (text: string) {
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    program: text,
  });

  return path.join(folder, 'program');
});

layer(NodeServices.layer)('setFuses', (it) => {
  it.effect('sets every fuse to what the Launcher needs', () => {
    return Effect.gen(function* () {
      const program = yield* programOf(programText(KNOWN_FUSES));

      yield* setFuses(program);

      const fuses = yield* fusesOf(program);

      assert.deepStrictEqual(fuses, EXPECTED_FUSES);
    });
  });

  it.effect.skipIf(Option.isNone(electronPath()))('has decided on every fuse of the installed Electron', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const electron = yield* Effect.fromOption(electronPath());
      const program = yield* programOf('');

      yield* fileSystem.copyFile(pathToFuseFile(electron), program);
      yield* setFuses(program);

      const fuses = yield* fusesOf(program);

      assert.deepStrictEqual(fuses, EXPECTED_FUSES);
    });
  });

  it.effect('refuses an Electron with a fuse nobody has decided on, and leaves it as it was', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const text = programText(KNOWN_FUSES + 1);
      const program = yield* programOf(text);
      const { message } = yield* Effect.flip(setFuses(program));
      const left = yield* fileSystem.readFileString(program);

      assert.include(message, `has ${KNOWN_FUSES + 1} fuses`);
      assert.strictEqual(left, text);
    });
  });

  it.effect('refuses a program that has no fuses', () => {
    return Effect.gen(function* () {
      const program = yield* programOf('no fuse');
      const { message } = yield* Effect.flip(setFuses(program));

      assert.include(message, 'Could not find sentinel');
    });
  });
});
