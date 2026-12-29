import { layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { overridingFileSystem, printedBy, structuredLogs } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Layer, PlatformError } from 'effect';
import { TestConsole } from 'effect/testing';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { pathIn } from '#tests/helpers/viewer-folders.ts';
import { NEWER, openedToLook, readyToUpdate } from '#tests/helpers/viewer-histories.ts';

/**
 * What an app shows whose newer Version is installed.
 */
const SHOWN = InstallState.cases.Installed.make({
  version: NEWER,
});

/**
 * The line an app leaves in its log where it cannot read what it knew of its Versions.
 */
const lineOf = (reason: string) => {
  return {
    annotations: {
      reason,
    },
    message: 'version_history_not_read',
  };
};

// A test console per case, so each reads only what its own app logged.
layer(Layer.mergeAll(INSTALL_PLATFORM, structuredLogs, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('What is known of the installed Versions', (it) => {
  it.effect('is nothing, without a word, where an app kept no history', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;
      const { logLines, value } = yield* printedBy(openedToLook(app));

      assertSome(value.shown, SHOWN);
      deepStrictEqual(logLines, []);
    });
  });

  it.effect('is nothing where the file was damaged, which the log says', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* readyToUpdate;
      const history = yield* pathIn(app, 'history.json');

      yield* fileSystem.writeFileString(history, '{"refused":["1.1.0"');
      const { logLines, value } = yield* printedBy(openedToLook(app));

      assertSome(value.shown, SHOWN);
      deepStrictEqual(logLines, [lineOf('SchemaError')]);
    });
  });

  it.effect('is nothing where the disk does not give the file, and the installed Version is used all the same', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* readyToUpdate;
      const history = yield* pathIn(app, 'history.json');

      const failing = overridingFileSystem(fileSystem, {
        readFile: (file) => {
          if (file !== history) {
            return fileSystem.readFile(file);
          }

          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              method: 'readFile',
              module: 'FileSystem',
            }),
          );
        },
      });

      const { logLines, value } = yield* printedBy(Effect.provideService(openedToLook(app), FileSystem.FileSystem, failing));

      assertSome(value.shown, SHOWN);
      deepStrictEqual(logLines, [lineOf('PermissionDenied')]);
    });
  });
});
