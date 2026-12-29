import { absentWhenMissing, provideBuilt } from '@microeinhundert/effect-kit';
import { inRealTime, temporaryDirectory } from '@microeinhundert/test-kit';
import { AppUpdateState, VersionNumber } from '@microeinhundert/updates';
import { FreeSpace } from '@microeinhundert/updates/installing';
import { AppManifest, type AppOpening, AppSeal } from '@microeinhundert/updates/mac-app';
import { bundledManifest, macAppOffer, type OfferingSource, offeringSource, PLENTY, roomOf, WHOLE_SEAL, withUnusedHandOver } from '@microeinhundert/updates/testing';
import { Effect, FileSystem, Layer, MutableRef, Number, Option, Path, Predicate, Ref, Stream } from 'effect';

import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { launcherUpdateLayerNoDeps } from '#src/features/launcher-update/lib/launcher-updater.ts';
import { LauncherOpening } from '#src/features/launcher-update/model/launcher-opening.ts';
import { LAUNCHER } from '#src/features/launcher-update/model/launcher-product.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { PLAIN_OPENING } from '#tests/helpers/this-launcher.ts';

/**
 * The newer Launcher these tests offer.
 */
export const NEWER_LAUNCHER = VersionNumber.make('0.2.0');

/**
 * A Launcher in an app of its own on this Mac, the folder it keeps its files in, what its start gave, and the source of
 * its newer Versions.
 */
export interface AppLauncher extends OfferingSource {
  readonly folder: string;
  readonly identity: ThisLauncher['Service'];
  readonly opening: AppOpening;
}

/**
 * A stand-in for a Launcher somebody has put into a folder and opened, whose source offers no newer one yet.
 */
export const appLauncher = Effect.gen(function* () {
  const path = yield* Path.Path;
  const offering = yield* offeringSource;

  const applications = yield* temporaryDirectory({
    [LAUNCHER.executable]: '#!/bin/sh\n',
  });

  const launcher: AppLauncher = {
    ...offering,
    folder: yield* temporaryDirectory(),
    identity: ThisLauncher.of({
      applications: Option.none(),
      args: [],
      bundle: Option.some(path.join(applications, LAUNCHER.bundle)),
      platform: THIS_PLATFORM,
      source: Option.some(offering.source),
      system: '15.7.2',
      version: VersionNumber.make('0.1.0'),
    }),
    opening: PLAIN_OPENING,
  };

  return launcher;
});

/**
 * Offers a stand-in for a packaged Launcher at the source of a Launcher.
 */
const offerLauncher = macAppOffer(LAUNCHER);

/**
 * A Launcher whose source offers the {@link NEWER_LAUNCHER}.
 */
export const offeredLauncher = Effect.gen(function* () {
  const launcher = yield* appLauncher;

  yield* offerLauncher(launcher, {
    platform: THIS_PLATFORM,
    version: NEWER_LAUNCHER,
  });

  return launcher;
});

/**
 * A Launcher that macOS runs from a temporary place, which may move to a stand-in for the Applications folder, and the
 * path it would have there.
 */
export const misplacedLauncher = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcher = yield* appLauncher;

  const root = yield* temporaryDirectory({
    [`AppTranslocation/5B0F2D3C/d/${LAUNCHER.executable}`]: '#!/bin/sh\n',
    'Applications/Other.app/Contents/Info.plist': 'another app\n',
  });

  const shared = path.join(root, 'Applications');

  const misplaced: AppLauncher = {
    ...launcher,
    identity: ThisLauncher.of({
      ...launcher.identity,
      applications: Option.some({
        home: path.join(root, 'home', 'Applications'),
        shared,
      }),
      bundle: Option.some(path.join(root, 'AppTranslocation', '5B0F2D3C', 'd', LAUNCHER.bundle)),
    }),
  };

  return {
    launcher: misplaced,
    moved: path.join(shared, LAUNCHER.bundle),
  };
});

/**
 * What of a change to another Launcher its record says while the old one quits, none where no change has begun.
 */
export const begunChange = Effect.fnUntraced(function* ({ folder }: AppLauncher) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* absentWhenMissing(fileSystem.readFileString(path.join(folder, 'launcher', 'hand-over', 'awaited.json')));
});

/**
 * A Mac that finds every seal whole and reads what each stand-in says of itself.
 */
export const STAND_IN_MAC = Layer.merge(Layer.succeed(AppSeal, WHOLE_SEAL), Layer.effect(AppManifest, bundledManifest));

/**
 * The update of a Launcher on a Mac with room.
 */
export const updateLayer = launcherUpdateLayerNoDeps.pipe(Layer.provide(Layer.succeed(FreeSpace, roomOf(MutableRef.make(PLENTY)))));

/**
 * What the update of a Launcher needs of the Launcher around it, with what quits that one.
 */
const aroundUpdate = ({ folder, identity, opening }: AppLauncher, quit: Effect.Effect<void>) => {
  return Layer.mergeAll(STAND_IN_MAC, Layer.succeed(LauncherFolder, folder), Layer.succeed(LauncherOpening, opening), Layer.succeed(LauncherQuit, quit), Layer.succeed(ThisLauncher, identity));
};

/**
 * Opens a Launcher for as long as the effect runs, which gets its update. A change to another one that is begun
 * meanwhile comes to nothing.
 */
export const whileOpen = <Value, Failure, Requirements>(launcher: AppLauncher, use: (update: LauncherUpdate['Service']) => Effect.Effect<Value, Failure, Requirements>, quit = Effect.void) => {
  return Effect.flatMap(LauncherUpdate, use).pipe(provideBuilt(updateLayer.pipe(Layer.provide(aroundUpdate(launcher, quit)))), withUnusedHandOver);
};

/**
 * Opens a Launcher for as long as the effect runs, and gives how often it was asked to quit meanwhile.
 */
export const quitsWhileOpen = Effect.fnUntraced(function* <Value, Failure, Requirements>(launcher: AppLauncher, use: (update: LauncherUpdate['Service']) => Effect.Effect<Value, Failure, Requirements>) {
  const quits = yield* Ref.make(0);

  yield* whileOpen(launcher, use, Ref.update(quits, Number.increment));

  return yield* Ref.get(quits);
});

/**
 * The states of the update of a Launcher up to the first of this kind, the last one that.
 */
export const statesTo = (kind: AppUpdateState['_tag']) => {
  return ({ changes }: LauncherUpdate['Service']) => {
    return changes.pipe(Stream.takeUntil(Predicate.isTagged(kind)), Stream.runCollect, inRealTime(`the update of the Launcher up to ${kind}`));
  };
};

/**
 * The states of the update of a Launcher from when it looks for one until it rests again without one.
 */
export const statesOfLook = ({ changes }: LauncherUpdate['Service']) => {
  return changes.pipe(Stream.dropWhile(AppUpdateState.guards.Idle), Stream.takeUntil(AppUpdateState.guards.Idle), Stream.runCollect, inRealTime('the look for a newer Launcher'));
};
