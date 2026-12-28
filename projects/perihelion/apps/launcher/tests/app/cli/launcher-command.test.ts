import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { printedBy, temporaryDirectory } from '@microeinhundert/test-kit';
import { InnerPath } from '@microeinhundert/updates';
import { AppSeal } from '@microeinhundert/updates/signing';
import { fileSha256, listVerifier, WHOLE_SEAL } from '@microeinhundert/updates/testing';
import { ByteSize, Effect, FileSystem, Layer, Path, Schema, Struct } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { STAGE } from '#src/features/install/model/stage-version.ts';
import { packagedStage, STAGE_EXECUTABLE } from '#tests/helpers/packaged-stage.ts';
import { runLauncher, signingArguments } from '#tests/helpers/signing-runs.ts';

/**
 * Reads the bytes of a key.
 */
const decodeBytes = Schema.decodeEffect(Schema.Uint8ArrayFromBase64);

/**
 * Reads the Stage's Version list with the keys a Launcher is built with.
 */
const verifyList = listVerifier(STAGE);

/**
 * A new key pair: the file of the private key, and the public key as the command printed it.
 */
const createdKey = Effect.gen(function* () {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const file = path.join(folder, 'key');
  const { logText } = yield* printedBy(runLauncher(['create-key', '--private-key', file]));

  return {
    file,
    publicKey: logText,
  };
});

/**
 * A packaged Stage of thirteen bytes in two files, and a file beside its archive for a new list. The link beside the
 * program counts for nothing.
 */
const smallStage = Effect.gen(function* () {
  const path = yield* Path.Path;

  const stage = yield* packagedStage({
    files: {
      'Stage.app/notes.txt': 'abc',
      [STAGE_EXECUTABLE]: '#!/bin/sh\n',
    },
  });

  return {
    list: path.join(path.dirname(stage.file), 'list.json'),
    stage,
  };
});

/**
 * The platform of the commands, on a machine that finds every seal whole.
 */
const Services = Layer.mergeAll(NodeServices.layer, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)), Layer.succeed(AppSeal, WHOLE_SEAL));

// A test console per case, so each reads only what its own run printed.
layer(Services, {
  buildPerTest: true,
})('Launcher command', (it) => {
  it.effect('sign-stage-version writes a list signed with the key, with the sizes and the hash of the archive', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file, publicKey } = yield* createdKey;
      const { list, stage } = yield* smallStage;
      const { logText } = yield* printedBy(runLauncher([...signingArguments(file, stage, list), '--new-list']));
      const text = yield* fileSystem.readFileString(list);
      const keyBytes = yield* decodeBytes(publicKey);
      const signed = yield* verifyList(text, [keyBytes]);
      const { size } = yield* fileSystem.stat(stage.file);
      const sha256 = yield* fileSha256(stage.file);

      assert.strictEqual(logText, `signed ${list} as number 1 with the key ${publicKey}`);
      deepStrictEqual(signed, {
        product: 'com.microeinhundert.perihelion.stage',
        sequence: 1,
        versions: [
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
        ],
      });
    });
  });

  it.effect('sign-stage-version refuses an archive without the program it is told of', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { list, stage } = yield* smallStage;

      const other = Struct.assign(stage, {
        executable: InnerPath.make('Stage.app/Other'),
      });

      const { message } = yield* Effect.flip(runLauncher([...signingArguments(file, other, list), '--new-list']));
      const isWritten = yield* fileSystem.exists(list);

      assert.strictEqual(message, `${stage.file} holds no Stage.app/Other`);
      assert.isFalse(isWritten);
    });
  });
});
