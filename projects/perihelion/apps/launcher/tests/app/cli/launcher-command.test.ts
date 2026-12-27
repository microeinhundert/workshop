import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { commandRuns, firstOf, printedBy, temporaryDirectory } from '@microeinhundert/test-kit';
import { ByteSize, Effect, FileSystem, Layer, Path, Schema, String } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { launcherCommand } from '#src/app/cli/launcher-command.ts';
import { SignedVersionList, VersionList } from '#src/features/install/model/version.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';
import { packagedStage, STAGE_EXECUTABLE } from '#tests/helpers/packaged-stage.ts';

/**
 * Runs `launcher` on arguments.
 */
const runLauncher = commandRuns(launcherCommand);

/**
 * Reads the bytes of a key or a signature.
 */
const decodeBytes = Schema.decodeEffect(Schema.Uint8ArrayFromBase64);

/**
 * Reads the file at the address of the list.
 */
const decodeSigned = Schema.decodeEffect(Schema.fromJsonString(SignedVersionList));

/**
 * Reads the list it holds.
 */
const decodeList = Schema.decodeEffect(VersionList);

/**
 * A new key pair: the file of the private key, its text, and what the command printed.
 */
const createdKey = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const file = path.join(folder, 'key');
  const { errorText, logText } = yield* printedBy(runLauncher(['create-key', '--private-key', file]));
  const privateText = yield* fileSystem.readFileString(file);

  return {
    errorText,
    file,
    logText,
    privateText: String.trim(privateText),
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
  it.effect('create-key prints the public key of the private key it writes, and not the private key', () => {
    return Effect.gen(function* () {
      const signature = yield* Signature.Signature;
      const { errorText, logText, privateText } = yield* createdKey;
      const message = new TextEncoder().encode('a list');
      const privateBytes = yield* decodeBytes(privateText);
      const publicBytes = yield* decodeBytes(logText);
      const privateKey = yield* Signature.privateKey(Signature.ed25519, privateBytes);
      const publicKey = yield* Signature.publicKey(Signature.ed25519, publicBytes);
      const signed = yield* signature.sign(privateKey, message);
      const isPair = yield* signature.verify(publicKey, signed, message);

      assert.isTrue(isPair);
      assert.notInclude(logText + errorText, privateText);
    });
  });

  it.effect('create-key writes the private key for its owner alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { mode } = yield* fileSystem.stat(file);

      assert.strictEqual(mode & 0o777, 0o600);
    });
  });

  it.effect('create-key never writes over a key', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file, privateText } = yield* createdKey;
      const { message } = yield* Effect.flip(runLauncher(['create-key', '--private-key', file]));
      const kept = yield* fileSystem.readFileString(file);

      assert.strictEqual(message, `${file} exists already. Name a file that does not, so that no key is lost`);
      assert.strictEqual(String.trim(kept), privateText);
    });
  });

  it.effect('sign-stage-version writes a list signed with the key, with the sizes and the hash of the archive', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const signature = yield* Signature.Signature;
      const { file, logText: publicText } = yield* createdKey;
      const { args, list, stage } = yield* signingArguments(file);
      const { logText } = yield* printedBy(runLauncher(args));
      const text = yield* fileSystem.readFileString(list);
      const signed = yield* decodeSigned(text);
      const publicBytes = yield* decodeBytes(publicText);
      const publicKey = yield* Signature.publicKey(Signature.ed25519, publicBytes);
      const isSigned = yield* signature.verify(publicKey, signed.signature, new TextEncoder().encode(signed.list));
      const { versions } = yield* decodeList(signed.list);
      const { size } = yield* fileSystem.stat(stage.file);
      const sha256 = yield* fileSha256(stage.file);

      assert.strictEqual(logText, `signed ${list}`);
      assert.isTrue(isSigned);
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

  it.effect.each([
    {
      address: 'https://files.invalid/stage-v1.0.0/stage-1.0.0.tar.gz',
    },
    {
      address: 'http://localhost:8080/stage-1.0.0.tar.gz',
    },
  ])('sign-stage-version names the archive at $address where it is told so, with the hash of the file here', ({ address }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { args, list, stage } = yield* signingArguments(file);

      yield* runLauncher([...args, '--archive-address', address]);
      const text = yield* fileSystem.readFileString(list);
      const signed = yield* decodeSigned(text);
      const { versions } = yield* decodeList(signed.list);
      const { archive, sha256 } = yield* firstOf(versions);
      const hashHere = yield* fileSha256(stage.file);

      assert.strictEqual(archive, address);
      assert.strictEqual(sha256, hashHere);
    });
  });

  it.effect.each([
    {
      address: 'http://files.invalid/stage-1.0.0.tar.gz',
    },
    {
      address: 'ftp://localhost/stage-1.0.0.tar.gz',
    },
  ])('sign-stage-version refuses to name the archive at $address', ({ address }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { args, list } = yield* signingArguments(file);
      const { errorText } = yield* printedBy(Effect.flip(runLauncher([...args, '--archive-address', address])));
      const isWritten = yield* fileSystem.exists(list);

      assert.include(errorText, 'an https address, or an http address of this machine');
      assert.isFalse(isWritten);
    });
  });

  it.effect('sign-stage-version refuses a file that holds no key, without quoting it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        key: 'a secret that is no key',
      });

      const key = path.join(folder, 'key');
      const { args, list } = yield* signingArguments(key);
      const { errorText, logText, value } = yield* printedBy(Effect.flip(runLauncher(args)));
      const isWritten = yield* fileSystem.exists(list);

      assert.strictEqual(value.message, `${key} holds no signing key (SchemaError)`);
      assert.notInclude(logText + errorText, 'a secret');
      assert.isFalse(isWritten);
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

  it.effect('sign-stage-version refuses a file that is no archive', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { args, stage } = yield* signingArguments(file);

      yield* fileSystem.writeFileString(stage.file, 'no archive');
      const { message } = yield* Effect.flip(runLauncher(args));

      assert.strictEqual(message, `${stage.file} cannot be unpacked`);
    });
  });
});
