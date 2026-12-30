import { findPackageJSON } from 'node:module';
import { pathToFileURL } from 'node:url';

import { Effect, Path } from 'effect';

/**
 * The folder of the package `phonon-tts` that the Launcher in a folder runs the voice's
 * model with, so that the runtime beside the model is of the very version that loads it.
 */
export const voicePackageOf = Effect.fn('voicePackageOf')(function* (launcherFolder: string) {
  const path = yield* Path.Path;
  const manifest = yield* Effect.fromNullishOr(findPackageJSON('phonon-tts', pathToFileURL(path.join(launcherFolder, 'package.json'))));

  return path.dirname(manifest);
});
