import { packager } from '@electron/packager';
import { Array, Console, Effect } from 'effect';
import { Command } from 'effect/cli';
import electron from 'electron/package.json' with { type: 'json' };

import manifest from '#package.json' with { type: 'json' };
import { packageOptions } from '#src/app/lib/package-options.ts';
import { packagedApp } from '#src/app/lib/packaged-electron-app.ts';
import { packedLauncher, packedText } from '#src/app/lib/packed-launcher.ts';

/**
 * The Launcher's folder, three above this module's.
 */
const LAUNCHER_FOLDER = `${import.meta.dirname}/../../..`;

/**
 * Makes the app people download from the Launcher's build, packs
 * it into its archive, and prints what there is to know of both.
 */
const packageLauncher = Effect.fn('packageLauncher')(function* () {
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

/**
 * `package`: makes the app and its archive from the Launcher's build and voice.
 */
export const packageCommand = Command.make('package', {}, packageLauncher).pipe(
  Command.withDescription(
    'Make the app people download, and its archive, in packaged/, from the build in dist/ and the voice in voice/, and print what signing it as a Version needs. The npm script of the same name makes the build and fetches the voice first',
  ),
);
