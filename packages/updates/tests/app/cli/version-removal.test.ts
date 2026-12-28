import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { printedBy } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Struct } from 'effect';

import { COMMAND_PLATFORM, createdKey } from '#tests/helpers/command-platform.ts';
import { furtherArguments, removalArguments, runRemoveViewer, runSignViewer, viewerArguments, viewerListIn } from '#tests/helpers/signing-runs.ts';

/**
 * A list that a key has signed with two Versions of the viewer, 1.4.0 and 1.5.0.
 */
const listOfTwo = Effect.gen(function* () {
  const key = yield* createdKey;
  const { args, list } = yield* viewerArguments(key.file);

  yield* runSignViewer(args);

  const further = yield* furtherArguments({
    key: key.file,
    list,
    version: '1.5.0',
  });

  yield* runSignViewer(further);

  return {
    key,
    list,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(COMMAND_PLATFORM, {
  buildPerTest: true,
})('Removing a Version', (it) => {
  it.effect('takes that one off the list under the next number, and no other', () => {
    return Effect.gen(function* () {
      const { key, list } = yield* listOfTwo;
      const { logText } = yield* printedBy(runRemoveViewer(removalArguments(key.file, list, '1.5.0')));
      const { sequence, versions } = yield* viewerListIn(list, key.logText);

      assert.strictEqual(logText, `signed ${list} as number 3 with the key ${key.logText}`);
      assert.strictEqual(sequence, 3);
      deepStrictEqual(Array.map(versions, Struct.get('version')), ['1.4.0']);
    });
  });

  it.effect('goes on with the spare key where a person names the one that has signed the list', () => {
    return Effect.gen(function* () {
      const { key, list } = yield* listOfTwo;
      const spare = yield* createdKey;

      yield* runRemoveViewer([...removalArguments(spare.file, list, '1.4.0'), '--current-key', key.logText]);
      const { versions } = yield* viewerListIn(list, spare.logText);

      deepStrictEqual(Array.map(versions, Struct.get('version')), ['1.5.0']);
    });
  });

  it.effect.each([
    {
      args: ['--viewer-version', '1.6.0', '--platform', 'darwin-arm64'],
      named: '1.6.0 for darwin-arm64',
    },
    {
      args: ['--viewer-version', '1.5.0', '--platform', 'darwin-x64'],
      named: '1.5.0 for darwin-x64',
    },
  ])('signs nothing where the list does not name $named', ({ args, named }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { key, list } = yield* listOfTwo;
      const before = yield* fileSystem.readFileString(list);
      const { message } = yield* Effect.flip(runRemoveViewer(['--private-key', key.file, '--list', list, ...args]));
      const after = yield* fileSystem.readFileString(list);

      assert.strictEqual(message, `${list} does not name ${named}`);
      assert.strictEqual(after, before);
    });
  });

  it.effect('begins no list', () => {
    return Effect.gen(function* () {
      const { file } = yield* createdKey;
      const missing = `${file}.list`;
      const { message } = yield* Effect.flip(runRemoveViewer(removalArguments(file, missing, '1.5.0')));

      assert.strictEqual(message, `${missing} does not exist`);
    });
  });
});
