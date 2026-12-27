import { LookupTable } from '@microeinhundert/effect-kit';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import type { InstallFailure, VersionNumber } from '@microeinhundert/updates';
import { failureReason, type FetchPurpose, openVersionInstall } from '@microeinhundert/updates/installing';
import { Effect, Layer, Path } from 'effect';

import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { LauncherStageSource } from '#src/features/install/model/launcher-stage-source.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { STAGE, type StageVersion } from '#src/features/install/model/stage-version.ts';
import { traced, type TraceName } from '#src/shared/lib/launcher-trace.ts';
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
 * What the trace of a Stage that is fetched is called: the first one, which a person waits for, or a newer one.
 */
const TRACES = LookupTable.make<FetchPurpose, TraceName>({
  install: 'stage.install',
  update: 'stage.update',
});

/**
 * Writes to the log that a Stage did not arrive.
 */
const WARNINGS = LookupTable.make<FetchPurpose, Effect.Effect<void>>({
  install: Effect.logWarning('stage_install_failed'),
  update: Effect.logWarning('stage_update_failed'),
});

/**
 * Writes the reason of a failure to the log, since the state carries no cause out of this process, and no screen shows
 * that a newer Stage failed to arrive.
 */
const logFailure = (failure: InstallFailure, purpose: FetchPurpose) => {
  return Effect.annotateLogs(WARNINGS.get(purpose), {
    failure: failure._tag,
    reason: failureReason(failure),
  });
};

/**
 * Writes a Stage that did not start and is never tried again to the log.
 */
const logRefused = (version: VersionNumber) => {
  return Effect.logWarning('stage_refused').pipe(
    Effect.annotateLogs({
      version,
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
    aroundFetch: (fetch, purpose) => {
      return traced(TRACES.get(purpose))(fetch);
    },
    folder: path.join(launcherFolder, 'stage'),
    isFitting,
    onFailed: logFailure,
    onRefused: logRefused,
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
