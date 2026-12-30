import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { InnerPath } from '@microeinhundert/updates';
import { fileSha256 } from '@microeinhundert/updates/signing';
import { CODE_HASH, packedArchive } from '@microeinhundert/updates/testing';
import { ByteSize, Effect, FileSystem, Path, Schema } from 'effect';

import { packagedStage } from '#tests/helpers/packaged-stage.ts';
import { COMMAND_PLATFORM, runLauncher, signingArguments } from '#tests/helpers/signing-runs.ts';

/**
 * The program a packaged Launcher starts with.
 */
const PROGRAM = InnerPath.make('Perihelion.app/Contents/MacOS/Perihelion');

/**
 * Reads what a list says, but for its signatures.
 */
const decodeList = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      list: Schema.fromJsonString(Schema.Json),
    }),
  ),
);

/**
 * A key, a packaged Launcher of ten bytes in its archive, and the file of a list that is not there yet.
 */
const packedLauncher = Effect.gen(function* () {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const key = path.join(folder, 'key');

  const archive = yield* packedArchive({
    files: {
      [PROGRAM]: '#!/bin/sh\n',
    },
    name: 'perihelion-launcher-1.4.0.tar.gz',
    program: PROGRAM,
  });

  yield* runLauncher(['create-key', '--private-key', key]);

  return {
    archive,
    key,
    list: path.join(folder, 'launcher-versions.json'),
  };
});

/**
 * What names a Version of the Launcher in a list, for both commands.
 */
const NAMED = ['--launcher-version', '1.4.0', '--platform', 'darwin-arm64'];

/**
 * Signs a packaged Launcher into its list, as the owner does.
 */
const signLauncher = ({ archive, key, list }: Effect.Success<typeof packedLauncher>, more: readonly string[] = ['--new-list'], minimumSystem = '13.0') => {
  return runLauncher(['sign-launcher-version', '--private-key', key, '--archive', archive, '--list', list, ...NAMED, '--minimum-system', minimumSystem, ...more]);
};

/**
 * What the file of a list says.
 */
const listIn = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);
  const { list } = yield* decodeList(text);

  return list;
});

layer(COMMAND_PLATFORM)('Launcher command, for the Launcher itself', (it) => {
  it.effect('sign-launcher-version writes a list of the Launcher alone, with everything a Version of it says', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const launcher = yield* packedLauncher;

      yield* signLauncher(launcher, ['--new-list', '--archive-address', 'https://example.com/releases/perihelion-launcher-1.4.0.tar.gz']);

      const list = yield* listIn(launcher.list);
      const { size } = yield* fileSystem.stat(launcher.archive);
      const sha256 = yield* fileSha256(launcher.archive);

      deepStrictEqual(list, {
        product: 'com.microeinhundert.perihelion',
        sequence: 1,
        versions: [
          {
            archive: 'https://example.com/releases/perihelion-launcher-1.4.0.tar.gz',
            cdhash: CODE_HASH,
            minimumSystem: '13.0',
            platform: 'darwin-arm64',
            sha256,
            size: ByteSize.toNumberUnsafe(size),
            unpackedSize: 10,
            version: '1.4.0',
          },
        ],
      });
    });
  });

  it.effect('sign-launcher-version refuses to add the Launcher to the list of the Stage', () => {
    return Effect.gen(function* () {
      const launcher = yield* packedLauncher;
      const stage = yield* packagedStage();

      yield* runLauncher([...signingArguments(launcher.key, stage, launcher.list), '--new-list']);
      const before = yield* listIn(launcher.list);
      const { message } = yield* Effect.flip(signLauncher(launcher, []));
      const after = yield* listIn(launcher.list);

      assert.include(message, 'The list is of another product.');
      deepStrictEqual(after, before);
    });
  });

  it.effect('sign-launcher-version refuses a Launcher that needs another macOS than is signed', () => {
    return Effect.gen(function* () {
      const launcher = yield* packedLauncher;
      const { message } = yield* Effect.flip(signLauncher(launcher, ['--new-list'], '12.0'));

      assert.include(message, 'its minimum system is 13.0 where 12.0 is to be signed');
    });
  });

  it.effect('remove-launcher-version takes one Version of the Launcher off its list', () => {
    return Effect.gen(function* () {
      const launcher = yield* packedLauncher;

      yield* signLauncher(launcher);
      yield* runLauncher(['remove-launcher-version', '--private-key', launcher.key, '--list', launcher.list, ...NAMED]);
      const list = yield* listIn(launcher.list);

      deepStrictEqual(list, {
        product: 'com.microeinhundert.perihelion',
        sequence: 2,
        versions: [],
      });
    });
  });
});
