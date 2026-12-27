import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import type { InstallFailure } from '@microeinhundert/updates';
import { failureReason, openVersionInstall } from '@microeinhundert/updates/installing';
import { Effect, Layer, Path } from 'effect';

import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { LauncherStageSource } from '#src/features/install/model/launcher-stage-source.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { STAGE, type StageVersion } from '#src/features/install/model/stage-version.ts';
import { traced } from '#src/shared/lib/launcher-trace.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * The file in the folder of an installed Stage that says which Version it is. Its name is older than the word Version
 * and stays, since a Stage with a record of another name would not be found.
 */
const RECORD_FILE = 'release.json';

/**
 * Whether this Launcher can drive a Stage on this machine.
 */
const isFitting = ({ apiVersion, platform }: StageVersion) => {
  return apiVersion === STAGE_API_VERSION && platform === THIS_PLATFORM;
};

/**
 * Writes the reason of a failure to the log, since the state carries no cause out of this process.
 */
const logFailure = (failure: InstallFailure) => {
  return Effect.logWarning('stage_install_failed').pipe(
    Effect.annotateLogs({
      failure: failure._tag,
      reason: failureReason(failure),
    }),
  );
};

/**
 * Begins to get the Stage onto this machine, for as long as the scope is open.
 */
const openInstall = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;

  const install = yield* openVersionInstall({
    aroundFetch: traced('stage.install'),
    folder: path.join(launcherFolder, 'stage'),
    isFitting,
    onFailed: logFailure,
    product: STAGE,
    recordFile: RECORD_FILE,
    source: yield* LauncherStageSource,
  });

  return StageInstall.of(install);
});

/**
 * Gets the Stage onto this machine, over the network and the disk. Its HTTP client must not follow redirects by
 * itself, as `NodeHttpClient`'s do not, so that no redirect leaves HTTPS unseen.
 */
export const stageInstallLayerNoDeps = Layer.effect(StageInstall, openInstall);
