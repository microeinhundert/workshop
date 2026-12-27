import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Cause, Effect, ErrorReporter, FileSystem, Layer } from 'effect';

import { launcherLogLayer } from '#src/app/lib/launcher-log.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * Reports a crash in a Launcher that keeps its files in the folder.
 */
const crashedIn = (folder: string) => {
  const folderLayer = Layer.succeed(LauncherFolder, folder);

  return ErrorReporter.report(Cause.die('a lamp burst')).pipe(provideBuilt(Layer.provide(launcherLogLayer, folderLayer)));
};

layer(NodeServices.layer)('launcherLogLayer', (it) => {
  it.effect('writes an error that is reported to the log in the folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const parent = yield* fileSystem.makeTempDirectoryScoped();
      const folder = `${parent}/Perihelion`;

      yield* crashedIn(folder);

      const log = yield* fileSystem.readFileString(`${folder}/launcher.log`);

      assert.include(log, 'launcher_error_reported');
      assert.include(log, 'a lamp burst');
    });
  });

  it.effect('lets the Launcher run where the folder cannot be written to', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const file = yield* fileSystem.makeTempFileScoped();
      const exit = yield* Effect.exit(crashedIn(`${file}/Perihelion`));

      assert.strictEqual(exit._tag, 'Success');
    });
  });
});
