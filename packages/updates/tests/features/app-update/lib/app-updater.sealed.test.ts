import { layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Layer, MutableRef, Path, type PlatformError } from 'effect';

import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import { failureReason } from '#src/features/install/model/failure-reason.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import { AppManifest } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { freshEditor, offerPackaged, stateKindsOf, statesOfLook, statesTo, type TestEditor, whileRunning } from '#tests/helpers/editor-updates.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { CODESIGN, ran, sealedApp } from '#tests/helpers/sealed-app.ts';

/**
 * The number the really sealed editor says it has.
 */
const SEALED_EDITOR = VersionNumber.make('1.4.0');

/**
 * An older editor that runs on this Mac, whose source offers a really sealed one, packed after the given change to it.
 */
const editorOffered = Effect.fnUntraced(
  function* (change: (app: string) => Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem>) {
    const path = yield* Path.Path;
    const appSeal = yield* AppSeal;
    const appManifest = yield* AppManifest;
    const fresh = yield* freshEditor;
    const { app, folder } = yield* sealedApp;
    const archives = yield* temporaryDirectory();
    const file = path.join(archives, 'editor.tar.gz');

    yield* change(app);
    yield* ran('/usr/bin/tar', ['-czf', file, '-C', folder, '.']);
    yield* offerPackaged(fresh, {
      cdhash: yield* appSeal.codeHashOf(app),
      file,
      minimumSystem: '13.0',
      platform: fresh.app.platform,
      version: SEALED_EDITOR,
    });
    MutableRef.set(fresh.seal, appSeal);
    MutableRef.set(fresh.manifest, appManifest);

    const older: TestEditor = {
      ...fresh,
      app: {
        ...fresh.app,
        version: VersionNumber.make('1.3.0'),
      },
    };

    return older;
  },
  provideBuilt(Layer.merge(AppSeal.layerNoDeps, AppManifest.layerNoDeps)),
);

/**
 * Whether this machine can seal an app.
 */
const isMac = FileSystem.FileSystem.use((fileSystem) => {
  return fileSystem.exists(CODESIGN);
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Updating an app a Mac has sealed', (it) => {
  it.effect('finds a newer one ready whose seal the Mac holds for whole', ({ skip }) => {
    return Effect.gen(function* () {
      if (!(yield* isMac)) {
        return skip();
      }

      const editor = yield* editorOffered(Function.constant(Effect.void));

      const states = yield* whileRunning(editor, statesTo('Ready'));

      assertSome(
        Array.last(states),
        AppUpdateState.cases.Ready.make({
          version: SEALED_EDITOR,
        }),
      );
    });
  });

  it.effect('refuses one of which a file was changed after it was sealed', ({ skip }) => {
    return Effect.gen(function* () {
      if (!(yield* isMac)) {
        return skip();
      }

      const editor = yield* editorOffered((app) => {
        return FileSystem.FileSystem.use((fileSystem) => {
          return fileSystem.writeFileString(`${app}/Contents/Resources/en/text`, 'changed\n');
        });
      });

      const states = yield* whileRunning(editor, statesOfLook);

      deepStrictEqual(stateKindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Idle']);
      deepStrictEqual(Array.map(MutableRef.get(editor.failures), failureReason), ['The seal of Editor.app does not hold: a sealed resource is missing or invalid']);
    });
  });
});
