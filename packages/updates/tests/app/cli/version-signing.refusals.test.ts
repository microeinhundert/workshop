import { assert, layer } from '@effect/vitest';
import { printedBy, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, String } from 'effect';

import { COMMAND_PLATFORM, createdKey } from '#tests/helpers/command-platform.ts';
import { runSignViewer, viewerArguments } from '#tests/helpers/signing-runs.ts';

// A test console per case, so each reads only what its own run printed.
layer(COMMAND_PLATFORM, {
  buildPerTest: true,
})('What the signing command of a product refuses', (it) => {
  it.effect.each([
    {
      address: 'http://files.invalid/viewer-1.4.0.tar.gz',
    },
    {
      address: 'ftp://localhost/viewer-1.4.0.tar.gz',
    },
  ])('refuses to name the archive at $address', ({ address }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { args, list } = yield* viewerArguments(file);
      const { errorText } = yield* printedBy(Effect.flip(runSignViewer([...args, '--archive-address', address])));
      const isWritten = yield* fileSystem.exists(list);

      assert.include(errorText, 'an https address, or an http address of this machine');
      assert.isFalse(isWritten);
    });
  });

  it.effect('refuses a file that holds no key, without quoting it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        key: 'a secret that is no key',
      });

      const key = path.join(folder, 'key');
      const { args, list } = yield* viewerArguments(key);
      const { errorText, logText, value } = yield* printedBy(Effect.flip(runSignViewer(args)));
      const isWritten = yield* fileSystem.exists(list);

      assert.strictEqual(value.message, `${key} holds no signing key (SchemaError)`);
      assert.notInclude(logText + errorText, 'a secret');
      assert.isFalse(isWritten);
    });
  });

  it.effect('refuses an archive without the program it is told of', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;

      const { archive, args, list } = yield* viewerArguments(file, {
        program: 'Viewer.app/Other',
      });

      const { errorText } = yield* printedBy(Effect.flip(runSignViewer(args)));
      const isWritten = yield* fileSystem.exists(list);

      assert.strictEqual(String.trim(errorText), `ERROR\n  ${archive} holds no Viewer.app/Other`);
      assert.isFalse(isWritten);
    });
  });

  it.effect('refuses a file that is no archive', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { archive, args } = yield* viewerArguments(file);

      yield* fileSystem.writeFileString(archive, 'no archive');
      const { message } = yield* Effect.flip(runSignViewer(args));

      assert.strictEqual(message, `${archive} cannot be unpacked`);
    });
  });

  it.effect('refuses a field of the product that its Version does not take', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;

      const { archive, args, list } = yield* viewerArguments(file, {
        protocol: '0',
      });

      const { errorText } = yield* printedBy(Effect.flip(runSignViewer(args)));
      const isWritten = yield* fileSystem.exists(list);

      assert.strictEqual(String.trim(errorText), `ERROR\n  ${archive} cannot be signed with what the command was told of it: Expected a value greater than 0\n  at ["protocol"]`);
      assert.isFalse(isWritten);
    });
  });
});
