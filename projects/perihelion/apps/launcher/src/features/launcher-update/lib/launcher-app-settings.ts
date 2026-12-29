import type { AppStartSettings } from '@microeinhundert/updates/mac-app';
import { Effect, Path, Struct } from 'effect';

import { LAUNCHER } from '#src/features/launcher-update/model/launcher-product.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * What the start of the Launcher and its update both know of it: the app it is, the
 * folder its newer Versions are kept in beside the Stage's, and where they come from.
 */
export const launcherAppSettings = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;
  const thisLauncher = yield* ThisLauncher;

  const settings: AppStartSettings = {
    app: Struct.pick(thisLauncher, ['bundle', 'platform', 'system', 'version']),
    folder: path.join(launcherFolder, 'launcher'),
    product: LAUNCHER,
    source: thisLauncher.source,
  };

  return settings;
});
