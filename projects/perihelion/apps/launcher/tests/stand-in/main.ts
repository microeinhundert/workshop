import { randomToken } from '@microeinhundert/effect-kit';
import { Config, Effect, FileSystem, Function, Option, Path } from 'effect';
import { app } from 'electron';

import { openLauncher } from '#src/app/lib/open-launcher.ts';
import { standInServices } from '#tests/stand-in/stand-in-services.ts';

/**
 * The folder named by `STAND_IN_FOLDER`, or else a new one among the system's temporary files, which is removed with
 * the scope. That one is only named here, and made by Electron: making it would take a turn, in which Electron may get
 * ready and settle on the folder of the Launcher people download.
 */
const standInFolder = Effect.gen(function* () {
  const named = yield* Config.option(Config.String('STAND_IN_FOLDER'));

  if (Option.isSome(named)) {
    return named.value;
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const token = yield* randomToken;
  const folder = path.join(app.getPath('temp'), `perihelion-stand-in-${token}`);

  yield* Effect.addFinalizer(() => {
    return fileSystem
      .remove(folder, {
        force: true,
        recursive: true,
      })
      .pipe(Effect.orDie);
  });

  return folder;
});

/**
 * The Launcher with stand-ins for the Stage and for its download, for tests and pictures: the same page, routes and
 * window, built from this folder into a build of its own, so nothing here reaches the Launcher people download. One
 * Launcher runs at a time in each folder, so each run has its own.
 */
openLauncher({
  folder: standInFolder,
  services: Function.constant(standInServices),
});
