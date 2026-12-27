import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { commandRuns, printedBy, temporaryDirectory } from '@microeinhundert/test-kit';
import { listVerifier } from '@microeinhundert/updates';
import { fileSha256 } from '@microeinhundert/updates/installing';
import { ByteSize, Effect, FileSystem, Layer, Path, Schema } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { launcherCommand } from '#src/app/cli/launcher-command.ts';
import { STAGE } from '#src/features/install/model/stage-version.ts';
import { packagedStage, STAGE_EXECUTABLE } from '#tests/helpers/packaged-stage.ts';

/**
 * Runs `launcher` on arguments.
 */
const runLauncher = commandRuns(launcherCommand);

/**
 * Reads the bytes of a key.
 */
const decodeBytes = Schema.decodeEffect(Schema.Uint8ArrayFromBase64);

/**
 * Reads the Stage's Version list with the key a Launcher is built with.
 */
const verifyList = listVerifier(STAGE);

/**
 * A new key pair: the file of the private key, and the public key the command printed.
 */
const createdKey = Effect.gen(function* () {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const file = path.join(folder, 'key');
  const { logText } = yield* printedBy(runLauncher(['create-key', '--private-key', file]));
  const publicKey = yield* decodeBytes(logText);

  return {
    file,
    publicKey,
  };
});

/**
 * The arguments that sign a packaged Stage with a key into a list beside its archive, some of them changed.
 */
const signingArguments = Effect.fnUntraced(function* (key: string, executable?: string) {
  const path = yield* Path.Path;

  // Thirteen bytes in two files; the link beside the program counts for nothing.
  const stage = yield* packagedStage({
    files: {
      'Stage.app/notes.txt': 'abc',
      [STAGE_EXECUTABLE]: '#!/bin/sh\n',
    },
  });

  const list = path.join(path.dirname(stage.file), 'list.json');
  const named = ['--stage-version', stage.version, '--api-version', `${stage.apiVersion}`, '--platform', stage.platform, '--executable', executable ?? stage.executable];

  return {
    args: ['sign-stage-version', '--private-key', key, '--archive', stage.file, '--list', list, ...named],
    list,
    stage,
  };
});

/**
 * The platform of the commands.
 */
const Services = Layer.merge(NodeServices.layer, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)));

// A test console per case, so each reads only what its own run printed.
layer(Services, {
  buildPerTest: true,
})('Launcher command', (it) => {
  it.effect('sign-stage-version writes a list signed with the key, with the sizes and the hash of the archive', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const key = yield* createdKey;
      const { args, list, stage } = yield* signingArguments(key.file);
      const { logText } = yield* printedBy(runLauncher(args));
      const text = yield* fileSystem.readFileString(list);
      const versions = yield* verifyList(text, key);
      const { size } = yield* fileSystem.stat(stage.file);
      const sha256 = yield* fileSha256(stage.file);

      assert.strictEqual(logText, `signed ${list}`);
      deepStrictEqual(versions, [
        {
          apiVersion: stage.apiVersion,
          archive: 'stage-1.0.0.tar.gz',
          executable: stage.executable,
          platform: stage.platform,
          sha256,
          size: ByteSize.toNumberUnsafe(size),
          unpackedSize: 13,
          version: stage.version,
        },
      ]);
    });
  });

  it.effect('sign-stage-version refuses an archive without the program it is told of', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { args, list, stage } = yield* signingArguments(file, 'Stage.app/Other');
      const { message } = yield* Effect.flip(runLauncher(args));
      const isWritten = yield* fileSystem.exists(list);

      assert.strictEqual(message, `${stage.file} holds no Stage.app/Other`);
      assert.isFalse(isWritten);
    });
  });
});
