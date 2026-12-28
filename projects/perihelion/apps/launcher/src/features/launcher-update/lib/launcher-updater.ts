import type { InstallFailure } from '@microeinhundert/updates';
import { failureReason } from '@microeinhundert/updates/installing';
import { openAppUpdate } from '@microeinhundert/updates/mac-app';
import { Effect, Layer } from 'effect';

import { launcherAppSettings } from '#src/features/launcher-update/lib/launcher-app-settings.ts';
import { LauncherOpening } from '#src/features/launcher-update/model/launcher-opening.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { LauncherNotReplaced } from '#src/features/launcher-update/model/launcher-update-failures.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { traced } from '#src/shared/lib/launcher-trace.ts';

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
  const launcherOpening = yield* LauncherOpening;
  const launcherQuit = yield* LauncherQuit;
  const settings = yield* launcherAppSettings;

  const { changes, confirm, handOver } = yield* openAppUpdate({
    ...settings,
    aroundFetch: traced('launcher.update'),
    onFailed: logFailure,
    opening: launcherOpening,
  });

  /**
   * Has the Launcher go on where its page has answered in time, and quits it where the old one is put back.
   */
  const pageAnswered = Effect.gen(function* () {
    const goesOn = yield* confirm;

    if (!goesOn) {
      yield* launcherQuit;
    }
  });

  /**
   * Quits the Launcher where the newer one takes its place.
   */
  const restart = Effect.gen(function* () {
    const isReplaced = yield* handOver;

    if (!isReplaced) {
      return yield* LauncherNotReplaced.make({});
    }

    yield* launcherQuit;
  });

  return LauncherUpdate.of({
    changes,
    pageAnswered,
    restart: traced('launcher.restart')(restart),
  });
});

/**
 * Keeps the Launcher current, over the network and the disk. As with the Stage's installation, its HTTP client must not
 * follow redirects by itself.
 */
export const launcherUpdateLayerNoDeps = Layer.effect(LauncherUpdate, openUpdate);
