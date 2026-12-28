import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { packager } from '@electron/packager';
import { AppManifest, AppSeal } from '@microeinhundert/updates/signing';
import { Array, Console, Effect, Layer } from 'effect';
import electron from 'electron/package.json' with { type: 'json' };

import manifest from '#package.json' with { type: 'json' };
import { packageOptions } from '#src/app/lib/package-options.ts';
import { packagedApp } from '#src/app/lib/packaged-electron-app.ts';
import { packedLauncher, packedText } from '#src/app/lib/packed-launcher.ts';

/**
 * The Launcher's folder, two above this module's.
 */
const LAUNCHER_FOLDER = `${import.meta.dirname}/../..`;

/**
 * What is needed of the platform, which is a Mac.
 */
const PackageServices = Layer.provideMerge(Layer.mergeAll(AppManifest.layerNoDeps, AppSeal.layerNoDeps), NodeServices.layer);

/**
 * Makes the app people download from the Launcher's build, packs it into its archive, and prints what there is to know
 * of both.
 */
const program = Effect.gen(function* () {
  const options = packageOptions(LAUNCHER_FOLDER, {
    electron: electron.version,
    launcher: manifest.version,
  });

  const folders = yield* packagedApp(packager, options);

  const packed = yield* Effect.forEach(folders, packedLauncher, {
    concurrency: 1,
  });

  yield* Console.log(Array.join(Array.map(packed, packedText), '\n\n'));
});

program.pipe(Effect.provide(PackageServices), NodeRuntime.runMain());
