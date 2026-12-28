import { AppUpdateState, VersionNumber } from '@microeinhundert/updates';
import { Effect, Layer, Option, Ref, Stream } from 'effect';

import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';

/**
 * A Launcher that lies in no app, and whose build names no place to download from.
 */
export const PRIVATE_LAUNCHER = ThisLauncher.of({
  bundle: Option.none(),
  platform: THIS_PLATFORM,
  source: Option.none(),
  system: '15.7.2',
  version: VersionNumber.make('0.1.0'),
});

/**
 * The Launcher that runs, whose build names no place to download from.
 */
export const thisLauncherLayer = Layer.succeed(ThisLauncher, PRIVATE_LAUNCHER);

/**
 * The update of a Launcher, which stays as it is and writes down in `calls` what it was told.
 */
export const recordedUpdateLayer = (calls: Ref.Ref<readonly string[]>, state: AppUpdateState = AppUpdateState.cases.Off.make({})) => {
  return Layer.succeed(
    LauncherUpdate,
    LauncherUpdate.of({
      changes: Stream.succeed(state),
      restart: Ref.update(calls, (earlier) => {
        return [...earlier, 'restart the Launcher'];
      }),
    }),
  );
};

/**
 * The update of a Launcher of which no test reads what it was told.
 */
export const stillUpdateLayer = (state?: AppUpdateState) => {
  return Layer.unwrap(
    Effect.map(Ref.make<readonly string[]>([]), (calls) => {
      return recordedUpdateLayer(calls, state);
    }),
  );
};
