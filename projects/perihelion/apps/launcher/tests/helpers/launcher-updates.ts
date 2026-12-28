import { provideBuilt } from '@microeinhundert/effect-kit';
import { inRealTime, temporaryDirectory } from '@microeinhundert/test-kit';
import { AppUpdateState, VersionNumber } from '@microeinhundert/updates';
import { FreeSpace } from '@microeinhundert/updates/installing';
import { AppManifest, AppSeal } from '@microeinhundert/updates/mac-app';
import { bundledManifest, macAppOffer, type OfferingSource, offeringSource, PLENTY, roomOf, WHOLE_SEAL } from '@microeinhundert/updates/testing';
import { Effect, Layer, MutableRef, Option, Path, Predicate, Stream } from 'effect';

import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { launcherUpdateLayerNoDeps } from '#src/features/launcher-update/lib/launcher-updater.ts';
import { LAUNCHER } from '#src/features/launcher-update/model/launcher-product.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * The newer Launcher these tests offer.
 */
export const NEWER_LAUNCHER = VersionNumber.make('0.2.0');

/**
 * A Launcher in an app of its own on this Mac, the folder it keeps its files in, and the source of its newer Versions.
 */
export interface AppLauncher extends OfferingSource {
  readonly folder: string;
  readonly identity: ThisLauncher['Service'];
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
      bundle: Option.some(path.join(applications, LAUNCHER.bundle)),
      platform: THIS_PLATFORM,
      source: Option.some(offering.source),
      system: '15.7.2',
      version: VersionNumber.make('0.1.0'),
    }),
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
 * The update of a Launcher on a Mac with room, which finds every seal whole and reads what each stand-in says of
 * itself.
 */
export const updateLayer = launcherUpdateLayerNoDeps.pipe(Layer.provide([Layer.succeed(FreeSpace, roomOf(MutableRef.make(PLENTY))), Layer.succeed(AppSeal, WHOLE_SEAL), Layer.effect(AppManifest, bundledManifest)]));

/**
 * What the update of a Launcher needs of the Launcher around it, with what quits that one.
 */
const aroundUpdate = ({ folder, identity }: AppLauncher, quit: Effect.Effect<void>) => {
  return Layer.mergeAll(Layer.succeed(LauncherFolder, folder), Layer.succeed(LauncherQuit, quit), Layer.succeed(ThisLauncher, identity));
};

/**
 * Opens a Launcher for as long as the effect runs, which gets its update.
 */
export const whileOpen = <Value, Failure, Requirements>(launcher: AppLauncher, use: (update: LauncherUpdate['Service']) => Effect.Effect<Value, Failure, Requirements>, quit = Effect.void) => {
  return Effect.flatMap(LauncherUpdate, use).pipe(provideBuilt(updateLayer.pipe(Layer.provide(aroundUpdate(launcher, quit)))));
};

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
