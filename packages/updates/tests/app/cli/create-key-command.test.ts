import { assert, layer } from '@effect/vitest';
import { overridingFileSystem, printedBy, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Exit, FileSystem, Path, Schema, String } from 'effect';
import { Signature } from 'effect/crypto';

import { COMMAND_PLATFORM, createdKey, runCreateKey } from '#tests/helpers/command-platform.ts';

/**
 * Reads the bytes of a key.
 */
const decodeBytes = Schema.decodeEffect(Schema.Uint8ArrayFromBase64);

// A test console per case, so each reads only what its own run printed.
layer(COMMAND_PLATFORM, {
  buildPerTest: true,
})('create-key', (it) => {
  it.effect('prints the public key of the private key it writes, and not the private key', () => {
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

  it.effect('writes the private key for its owner alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { mode } = yield* fileSystem.stat(file);

      assert.strictEqual(mode & 0o777, 0o600);
    });
  });

  it.effect('never writes over a key', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file, privateText } = yield* createdKey;
      const { errorText } = yield* printedBy(Effect.flip(runCreateKey(['--private-key', file])));
      const kept = yield* fileSystem.readFileString(file);

      assert.strictEqual(String.trim(errorText), `ERROR\n  ${file} exists already. Name a file that does not, so that no key is lost`);
      assert.strictEqual(String.trim(kept), privateText);
    });
  });

  it.effect('makes no folder for a key', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const missing = path.join(folder, 'keys');
      const { errorText } = yield* printedBy(Effect.flip(runCreateKey(['--private-key', path.join(missing, 'key')])));

      assert.strictEqual(String.trim(errorText), `ERROR\n  ${missing} does not exist. Make the folder first, or name a file in one that does`);
    });
  });

  it.effect('leaves a fault of its own to be reported with its trace', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();

      const faulty = overridingFileSystem(fileSystem, {
        writeFile: () => {
          return Effect.die('a fault');
        },
      });

      const running = Effect.provideService(runCreateKey(['--private-key', path.join(folder, 'key')]), FileSystem.FileSystem, faulty);
      const { errorText, value } = yield* printedBy(Effect.exit(running));

      assert.isTrue(Exit.hasDies(value));
      assert.strictEqual(errorText, '');
    });
  });
});
