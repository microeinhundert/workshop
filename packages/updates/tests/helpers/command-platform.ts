import { NodeServices } from '@effect/platform-node';
import { commandRuns, printedBy, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Layer, Path, String } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { createKeyCommand } from '#src/app/cli/create-key-command.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * The platform of the commands: Node's own services, with keys and signatures, on a machine that finds every seal
 * whole.
 */
export const COMMAND_PLATFORM = Layer.mergeAll(NodeServices.layer, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)), Layer.succeed(AppSeal, WHOLE_SEAL));

/**
 * Runs `create-key` on arguments.
 */
export const runCreateKey = commandRuns(createKeyCommand);

/**
 * A new key pair: the file of the private key, its text, and what the command printed.
 */
export const createdKey = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const file = path.join(folder, 'key');
  const { errorText, logText } = yield* printedBy(runCreateKey(['--private-key', file]));
  const privateText = yield* fileSystem.readFileString(file);

  return {
    errorText,
    file,
    logText,
    privateText: String.trim(privateText),
  };
});
