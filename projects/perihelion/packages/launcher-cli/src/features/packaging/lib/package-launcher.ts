import { Effect } from 'effect';

import { packageOptions } from '#src/features/packaging/lib/package-options.ts';
import { packagedApp, type Packager } from '#src/features/packaging/lib/packaged-electron-app.ts';
import { packedLauncher } from '#src/features/packaging/lib/packed-launcher.ts';

/**
 * The Launcher that becomes an app: its folder, its version and that of its Electron.
 */
interface PackagedProject {
  readonly electron: string;
  readonly folder: string;
  readonly version: string;
}

/**
 * Has the packager make the app people download from the Launcher's
 * build, packs it into its archive, and gives what there is to know of both.
 */
export const packageLauncher = Effect.fn('packageLauncher')(function* (packager: Packager, { electron, folder, version }: PackagedProject) {
  const options = packageOptions(folder, {
    electron,
    launcher: version,
  });

  const folders = yield* packagedApp(packager, options);

  return yield* Effect.forEach(folders, packedLauncher, {
    concurrency: 1,
  });
});
