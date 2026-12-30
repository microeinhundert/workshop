import { Effect, FileSystem, Path, Schema } from 'effect';

import { LauncherProjectMissing } from '#src/shared/model/launcher-project-failures.ts';

/**
 * What the commands read of the Launcher's manifest. Its Electron is
 * pinned there alone, so the app is packaged with the one it is tested with.
 */
const LauncherManifest = Schema.fromJsonString(
  Schema.Struct({
    devDependencies: Schema.Struct({
      electron: Schema.String,
    }),
    name: Schema.Literal('@microeinhundert/perihelion-launcher'),
    version: Schema.String,
  }),
);

/**
 * Reads the text of the Launcher's manifest.
 */
const decodeManifest = Schema.decodeEffect(LauncherManifest);

/**
 * The Launcher in the given folder: the folder's full path, its version and that of its
 * Electron. Fails with `LauncherProjectMissing` where the folder does not hold it.
 */
export const launcherProjectIn = Effect.fn('launcherProjectIn')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = path.resolve(folder);

  const { devDependencies, version } = yield* Effect.gen(function* () {
    const text = yield* fileSystem.readFileString(path.join(root, 'package.json'));

    return yield* decodeManifest(text);
  }).pipe(
    Effect.mapError((cause) => {
      return LauncherProjectMissing.make({
        cause,
        message: `${root} does not hold the Launcher: run the command in projects/perihelion/apps/launcher.`,
      });
    }),
  );

  return {
    electron: devDependencies.electron,
    folder: root,
    version,
  };
});
