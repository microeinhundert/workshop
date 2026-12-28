import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Cause, Effect, ErrorReporter, FileSystem, Layer } from 'effect';

import { launcherLogLayer } from '#src/app/lib/launcher-log.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * Reports a crash in a run of a Launcher that keeps its files in the folder.
 */
const crashedIn = (folder: string, crash = 'a lamp burst') => {
  const folderLayer = Layer.succeed(LauncherFolder, folder);

  return ErrorReporter.report(Cause.die(crash)).pipe(provideBuilt(Layer.provide(launcherLogLayer, folderLayer)));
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

  it.effect('keeps the log of the run before beside the new one, and none older', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      yield* crashedIn(folder, 'the first run ended');
      yield* crashedIn(folder, 'the second run ended');
      yield* crashedIn(folder, 'the third run ended');

      const files = yield* fileSystem.readDirectory(folder);
      const log = yield* fileSystem.readFileString(`${folder}/launcher.log`);
      const before = yield* fileSystem.readFileString(`${folder}/launcher.previous.log`);

      assert.sameMembers(files, ['launcher.log', 'launcher.previous.log']);
      assert.include(log, 'the third run ended');
      assert.notInclude(log, 'the second run ended');
      assert.include(before, 'the second run ended');
      assert.notInclude(before, 'the first run ended');
    });
  });

  it.effect('begins its log anew where the one of the run before cannot be kept, and says so in it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      yield* fileSystem.makeDirectory(`${folder}/launcher.previous.log/in-the-way`, {
        recursive: true,
      });

      yield* crashedIn(folder, 'the first run ended');
      yield* crashedIn(folder, 'the second run ended');

      const log = yield* fileSystem.readFileString(`${folder}/launcher.log`);

      assert.include(log, 'previous_log_unkept');
      assert.include(log, 'the second run ended');
      assert.notInclude(log, 'the first run ended');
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
