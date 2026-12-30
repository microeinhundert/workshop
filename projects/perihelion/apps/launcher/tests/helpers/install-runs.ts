import { provideBuilt } from '@microeinhundert/effect-kit';
import { STAGE } from '@microeinhundert/perihelion-launcher-cli';
import { type PackagedStage, packagedStage } from '@microeinhundert/perihelion-launcher-cli/testing';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import type { VersionInstall, VersionSource } from '@microeinhundert/updates';
import { FreeSpace } from '@microeinhundert/updates/installing';
import { INSTALL_PLATFORM, nextVersion, type OfferingSource, offeringSource, PLENTY, roomOf, statesToEnd, versionOffer } from '@microeinhundert/updates/testing';
import { Context, Effect, Layer, MutableRef, Option } from 'effect';

import { stageInstallLayerNoDeps } from '#src/features/install/lib/stage-installer.ts';
import { LauncherStageSource } from '#src/features/install/model/launcher-stage-source.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * A Launcher of a test: its folder and the source it downloads from.
 */
export interface TestLauncher extends Omit<OfferingSource, 'source'> {
  readonly folder: string;
  readonly source: MutableRef.MutableRef<Option.Option<VersionSource>>;
}

/**
 * Offers a packaged Stage on the launcher's server, in one list signed with the launcher's own key.
 */
export const offer = versionOffer(STAGE);

/**
 * A launcher that has never been opened, whose server offers nothing yet.
 */
export const freshLauncher = Effect.gen(function* () {
  const { source, ...offering } = yield* offeringSource;

  const launcher: TestLauncher = {
    ...offering,
    folder: yield* temporaryDirectory(),
    source: MutableRef.make(Option.some(source)),
  };

  return launcher;
});

/**
 * Opens a launcher for as long as the effect runs, which gets the Stage's installation.
 */
export const opened = <Value, Failure, Requirements>({ folder, source }: TestLauncher, use: (install: VersionInstall) => Effect.Effect<Value, Failure, Requirements>) => {
  const launcherLayer = stageInstallLayerNoDeps.pipe(Layer.provide([Layer.succeed(FreeSpace, roomOf(MutableRef.make(PLENTY))), Layer.succeed(LauncherFolder, folder), Layer.succeed(LauncherStageSource, MutableRef.get(source))]));

  return Effect.flatMap(StageInstall, use).pipe(provideBuilt(launcherLayer));
};

/**
 * Opens a launcher until its installation has come to an end: the states up to it, and the Stage that is installed.
 */
export const openedToEnd = (launcher: TestLauncher) => {
  return opened(
    launcher,
    Effect.fnUntraced(function* (install) {
      const states = yield* statesToEnd(install);
      const installed = yield* nextVersion(install);

      return {
        installed,
        states,
      };
    }),
  );
};

/**
 * The packaged Stage the launchers of a suite are offered first, packed once for
 * the suite, since a program packs it: how long that takes is up to the machine.
 */
export class FirstStage extends Context.Service<FirstStage, PackagedStage>()('@microeinhundert/perihelion-launcher/tests/helpers/install-runs/FirstStage') {
  static readonly layerNoDeps = Layer.effect(this, packagedStage());
}

/**
 * What a suite runs with that installs the Stage: the platform, and the Stage its launchers are offered first.
 */
export const installSuiteLayer = FirstStage.layerNoDeps.pipe(Layer.provideMerge(INSTALL_PLATFORM));

/**
 * A launcher that has never been opened, whose server offers a Stage.
 */
export const offeredLauncher = Effect.gen(function* () {
  const launcher = yield* freshLauncher;
  const firstStage = yield* FirstStage;

  yield* offer(launcher, firstStage);

  return {
    launcher,
    stage: firstStage,
  };
});

/**
 * A launcher with an installed Stage, whose server offers nothing newer. It is closed.
 */
export const installedLauncher = Effect.tap(offeredLauncher, ({ launcher }) => {
  return opened(launcher, statesToEnd);
});

/**
 * A launcher with an installed Stage, whose server then offers a newer one. It is closed.
 */
export const offeredUpdate = Effect.gen(function* () {
  const { launcher, stage } = yield* installedLauncher;

  const newer = yield* packagedStage({
    version: '1.1.0',
  });

  yield* offer(launcher, newer);

  return {
    launcher,
    newer,
    stage,
  };
});
