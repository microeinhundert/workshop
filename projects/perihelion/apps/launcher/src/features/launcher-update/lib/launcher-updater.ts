import type { InstallFailure } from '@microeinhundert/updates';
import { failureReason } from '@microeinhundert/updates/installing';
import { openAppUpdate } from '@microeinhundert/updates/mac-app';
import { Effect, Layer, Path } from 'effect';

import { LAUNCHER } from '#src/features/launcher-update/model/launcher-product.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { traced } from '#src/shared/lib/launcher-trace.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * Writes the reason of a failure to the log, since no screen shows that a newer Launcher failed to arrive.
 */
const logFailure = (failure: InstallFailure) => {
  return Effect.logWarning('launcher_update_failed').pipe(
    Effect.annotateLogs({
      failure: failure._tag,
      reason: failureReason(failure),
    }),
  );
};

/**
 * Begins to keep the Launcher current, for as long as the scope is open.
 */
const openUpdate = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;
  const launcherQuit = yield* LauncherQuit;
  const { source, ...app } = yield* ThisLauncher;

  const update = yield* openAppUpdate({
    app,
    aroundFetch: traced('launcher.update'),
    folder: path.join(launcherFolder, 'launcher'),
    onFailed: logFailure,
    product: LAUNCHER,
    source,
  });

  return LauncherUpdate.of({
    ...update,
    restart: traced('launcher.restart')(launcherQuit),
  });
});

/**
 * Keeps the Launcher current, over the network and the disk. As with the Stage's installation, its HTTP client must not
 * follow redirects by itself.
 */
export const launcherUpdateLayerNoDeps = Layer.effect(LauncherUpdate, openUpdate);
