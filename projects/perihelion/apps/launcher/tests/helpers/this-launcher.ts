import { AppUpdateState, VersionNumber } from '@microeinhundert/updates';
import type { AppOpening } from '@microeinhundert/updates/mac-app';
import { Array, Effect, Layer, Option, Ref, Stream } from 'effect';

import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { LauncherNotReplaced, LauncherPlaceTaken } from '#src/features/launcher-update/model/launcher-update-failures.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';

/**
 * Where the update of a Launcher writes down what it was told, whether
 * its move has opened it, and whether it refuses to restart or to move.
 */
interface RecordedUpdate {
  readonly calls: Ref.Ref<readonly string[]>;
  readonly hasMoved?: boolean;
  readonly isRefusing?: boolean;
}

/**
 * A Launcher that lies in no app, and whose build names no place to download from.
 */
export const PRIVATE_LAUNCHER = ThisLauncher.of({
  applications: Option.none(),
  args: [],
  bundle: Option.none(),
  platform: THIS_PLATFORM,
  source: Option.none(),
  system: '27.3.1',
  version: VersionNumber.make('0.1.0'),
});

/**
 * What the start of a Launcher gives that no change to another one concerns.
 */
export const PLAIN_OPENING: AppOpening = {
  failure: Option.none(),
  hasToConfirm: false,
  setAside: Option.none(),
};

/**
 * The Launcher that runs, whose build names no place to download from.
 */
export const thisLauncherLayer = Layer.succeed(ThisLauncher, PRIVATE_LAUNCHER);

/**
 * What becomes of a restart that is asked for where no newer Launcher can take this one's place.
 */
const refuseRestart = Effect.failSync(() => {
  return LauncherNotReplaced.make({});
});

/**
 * What becomes of a move that is asked for where another Launcher lies already.
 */
const refuseMove = Effect.failSync(() => {
  return LauncherPlaceTaken.make({});
});

/**
 * The update of a Launcher, which stays as it is and writes down in `calls` what it
 * was told. Where it refuses, no newer Launcher takes its place, and it moves nowhere.
 */
export const recordedUpdateLayer = ({ calls, hasMoved = false, isRefusing = false }: RecordedUpdate, state: AppUpdateState = AppUpdateState.cases.Off.make({})) => {
  /**
   * Writes down what it was told.
   */
  const told = (call: string) => {
    return Ref.update(calls, Array.append(call));
  };

  return Layer.succeed(
    LauncherUpdate,
    LauncherUpdate.of({
      changes: Stream.succeed(state),
      hasMoved,
      move: isRefusing ? refuseMove : told('move the Launcher'),
      pageAnswered: told('the page has answered'),
      restart: isRefusing ? refuseRestart : told('restart the Launcher'),
    }),
  );
};

/**
 * The update of a Launcher of which no test reads what it was told.
 */
export const stillUpdateLayer = (state?: AppUpdateState) => {
  return Layer.unwrap(
    Effect.map(Ref.make<readonly string[]>([]), (calls) => {
      return recordedUpdateLayer(
        {
          calls,
        },
        state,
      );
    }),
  );
};
