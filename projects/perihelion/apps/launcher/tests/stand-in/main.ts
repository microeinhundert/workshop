import { randomToken } from '@microeinhundert/effect-kit';
import { Config, Duration, Effect, FileSystem, Function, Option, Path, Schedule } from 'effect';
import { app } from 'electron';

import { openLauncher } from '#src/app/lib/open-launcher.ts';
import { standInServices } from '#tests/stand-in/stand-in-services.ts';

/**
 * How long the removal of the folder waits before it tries again.
 */
const REMOVAL_PAUSE = Duration.millis(100);

/**
 * How often the removal of the folder is tried again, about a second in all.
 */
const REMOVAL_RETRIES = 10;

/**
 * Removes the folder of a run, as a best effort: Electron may still write into it, since the app has
 * not exited yet, so a removal that fails is tried again. One that keeps failing is logged as
 * `stand_in_folder_not_removed` and dropped, so a leftover folder never changes how the Launcher quits.
 */
const removeFolder = (fileSystem: FileSystem.FileSystem, folder: string) => {
  return fileSystem
    .remove(folder, {
      force: true,
      recursive: true,
    })
    .pipe(
      Effect.retry({
        schedule: Schedule.spaced(REMOVAL_PAUSE),
        times: REMOVAL_RETRIES,
      }),
      Effect.tapError((error) => {
        return Effect.logWarning('stand_in_folder_not_removed').pipe(
          Effect.annotateLogs({
            folder,
            reason: error.reason._tag,
          }),
        );
      }),
      Effect.ignore,
    );
};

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
    return removeFolder(fileSystem, folder);
  });

  return folder;
});

/**
 * The Launcher with stand-ins for the Stage and for its download, for tests and pictures: the same page, routes and
 * window, built from this folder into a build of its own, so nothing here reaches the Launcher people download. One
 * Launcher runs at a time in each folder, so each run has its own.
 */
// Electron writes the index of its cache once everything of the Launcher's has closed, and on
// Linux makes the folder removed by then anew for it. The page's files need no cache.
app.commandLine.appendSwitch('disable-http-cache');

openLauncher({
  folder: standInFolder,
  services: Function.constant(standInServices),
});
