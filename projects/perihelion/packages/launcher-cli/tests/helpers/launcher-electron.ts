import { findPackageJSON } from 'node:module';

import { Effect, FileSystem, Path } from 'effect';

/**
 * The folder of the Launcher.
 */
export const LAUNCHER_FOLDER = `${import.meta.dirname}/../../../../apps/launcher`;

/**
 * The path of the program of the Launcher's Electron. Fails where it is not downloaded: Electron's
 * own way to ask for it downloads it then, which a test must not.
 */
export const launcherElectron = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = yield* Effect.fromNullishOr(findPackageJSON('electron', `${LAUNCHER_FOLDER}/package.json`));
  const folder = path.dirname(manifest);
  const program = yield* fileSystem.readFileString(path.join(folder, 'path.txt'));

  return path.join(folder, 'dist', program);
});
