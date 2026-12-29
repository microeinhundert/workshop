import { NodeRuntime } from '@effect/platform-node';
import { Config, Effect, FileSystem, Layer, MutableRef, Option, Path } from 'effect';

import { openAppUpdate } from '#src/features/app-update/lib/app-updater.ts';
import type { AppUpdateSettings } from '#src/features/app-update/model/app-update-settings.ts';
import { HandOverMeans } from '#src/features/app-update/model/hand-over-means.ts';
import { Platform, VersionNumber } from '#src/features/version-list/model/version.ts';
import { AppManifest } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';
import { bundledManifest } from '#tests/helpers/bundled-manifest.ts';
import { statesTo } from '#tests/helpers/editor-updates.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM, PLENTY, roomOf } from '#tests/helpers/install-platform.ts';
import { A_SOURCE } from '#tests/helpers/scripted-source.ts';
import { SHORT_MEANS } from '#tests/helpers/stand-in-starts.ts';
import { WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * What the app says of itself and where it may move to.
 */
const movingSettings = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;
  const source = yield* A_SOURCE;
  const bundle = yield* Config.String('EDITOR_BUNDLE');
  const shared = yield* Config.String('EDITOR_APPLICATIONS');

  const settings: AppUpdateSettings = {
    app: {
      bundle: Option.some(bundle),
      platform: Platform.make('darwin-arm64'),
      system: '27.3.1',
      version: VersionNumber.make('1.4.0'),
    },
    applications: Option.some({
      home: path.join(root, 'home', 'Applications'),
      shared,
    }),
    args: [],
    folder: path.join(root, 'kept'),
    onFailed: Effect.logError,
    opening: {
      failure: Option.none(),
      hasToConfirm: false,
      setAside: Option.none(),
    },
    product: EDITOR,
    // It ends by itself once it has said what became of the move.
    quit: Effect.void,
    source: Option.some(source),
  };

  return settings;
});

/**
 * The Mac the app runs on, whose `open` is the one of the test.
 */
const STAND_IN_MAC = Layer.mergeAll(
  Layer.effect(AppManifest, bundledManifest),
  Layer.succeed(AppSeal, WHOLE_SEAL),
  Layer.succeed(FreeSpace, roomOf(MutableRef.make(PLENTY))),
  Layer.effect(
    HandOverMeans,
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* Config.String('EDITOR_ROOT');

      return HandOverMeans.of({
        ...SHORT_MEANS,
        opener: path.join(root, 'open'),
      });
    }),
  ),
).pipe(Layer.provideMerge(INSTALL_PLATFORM));

/**
 * An app that is opened where it cannot be replaced, moves to a folder where it can and quits:
 * only a process that ends shows whether the app opens from there. It runs from `EDITOR_BUNDLE`
 * in the folder `EDITOR_ROOT` that `standInPlaces` has made, and moves to `EDITOR_APPLICATIONS`.
 */
const moved = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* Config.String('EDITOR_ROOT');
  const settings = yield* movingSettings(root);
  const update = yield* openAppUpdate(settings);

  yield* statesTo('NotPossible')(update);
  const outcome = yield* update.move;

  yield* fileSystem.writeFileString(path.join(root, 'started'), outcome);
});

moved.pipe(Effect.scoped, Effect.provide(STAND_IN_MAC), NodeRuntime.runMain());
