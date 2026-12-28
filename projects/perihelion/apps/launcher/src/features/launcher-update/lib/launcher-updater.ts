import type { AppUpdate, InstallFailure } from '@microeinhundert/updates';
import { failureReason } from '@microeinhundert/updates/installing';
import { openAppUpdate } from '@microeinhundert/updates/mac-app';
import { Effect, Function, Layer, Match } from 'effect';

import { launcherAppSettings } from '#src/features/launcher-update/lib/launcher-app-settings.ts';
import { LauncherOpening } from '#src/features/launcher-update/model/launcher-opening.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { LauncherNotMoved, LauncherNotReplaced, LauncherPlaceTaken } from '#src/features/launcher-update/model/launcher-update-failures.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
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
 * Restarts for the newer Launcher that is ready, and fails where that one cannot take the place of this one.
 */
const restartedBy = Effect.fnUntraced(function* (handOver: AppUpdate['handOver']) {
  const isReplaced = yield* handOver;

  if (!isReplaced) {
    return yield* LauncherNotReplaced.make({});
  }
});

/**
 * Moves the Launcher, and fails where it stays where it is.
 */
const movedBy = (move: AppUpdate['move']) => {
  return Effect.flatMap(move, (outcome) => {
    return Match.value(outcome).pipe(
      Match.when('failed', () => {
        return Effect.fail(LauncherNotMoved.make({}));
      }),
      Match.when('taken', () => {
        return Effect.fail(LauncherPlaceTaken.make({}));
      }),
      Match.when('moved', Function.constant(Effect.void)),
      Match.exhaustive,
    );
  });
};

/**
 * Begins to keep the Launcher current, for as long as the scope is open.
 */
const openUpdate = Effect.gen(function* () {
  const launcherOpening = yield* LauncherOpening;
  const launcherQuit = yield* LauncherQuit;
  const { applications, args } = yield* ThisLauncher;
  const settings = yield* launcherAppSettings;

  const { changes, confirm, handOver, hasMoved, move } = yield* openAppUpdate({
    ...settings,
    applications,
    args,
    aroundFetch: traced('launcher.update'),
    onFailed: logFailure,
    opening: launcherOpening,
    quit: launcherQuit,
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

  return LauncherUpdate.of({
    changes,
    hasMoved,
    move: traced('launcher.move')(movedBy(move)),
    pageAnswered,
    restart: traced('launcher.restart')(restartedBy(handOver)),
  });
});

/**
 * Keeps the Launcher current, over the network and the disk. As with the Stage's installation, its HTTP client must not
 * follow redirects by itself.
 */
export const launcherUpdateLayerNoDeps = Layer.effect(LauncherUpdate, openUpdate);
