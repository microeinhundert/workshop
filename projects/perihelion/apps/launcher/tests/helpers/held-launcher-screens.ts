import { AppUpdateState, UpdateState, VersionMissing } from '@microeinhundert/updates';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { BEGINNING, DOWNLOADING_A_THIRD, failed, type HeldScreen, INSTALLED, LOST_WAITING, moved, NEWER_LAUNCHER, NEWER_STAGE, PLAYING, READY, running, updating, updatingLauncher } from '#tests/helpers/held-states.ts';
import { LAUNCHER_MOVABLE, LAUNCHER_MOVABLE_HOME, LAUNCHER_MOVING, launcherStuck } from '#tests/helpers/stuck-launchers.ts';

/**
 * A newer Launcher that is downloaded.
 */
const ARRIVING = AppUpdateState.cases.Downloading.make({
  received: 51_400_000,
  size: 118_600_000,
  version: NEWER_LAUNCHER,
});

/**
 * A newer Stage that is downloaded beside what the Launcher says of itself.
 */
const STAGE_ARRIVING = UpdateState.cases.Downloading.make({
  received: 47_100_000_000,
  size: 110_800_000_000,
  version: NEWER_STAGE,
});

/**
 * A newer Launcher that is ready.
 */
const NEWER_READY = AppUpdateState.cases.Ready.make({
  version: NEWER_LAUNCHER,
});

/**
 * A newer Launcher that did not work, so that the old one was put back.
 */
const SET_ASIDE = AppUpdateState.cases.SetAside.make({
  inUse: INSTALLED.version,
  reason: 'failed',
  version: NEWER_LAUNCHER,
});

/**
 * A newer Launcher that the system did not let into the place of the old one.
 */
const UNMOVED = AppUpdateState.cases.SetAside.make({
  inUse: INSTALLED.version,
  reason: 'unmoved',
  version: NEWER_LAUNCHER,
});

/**
 * A Stage that waits to be started, in a Launcher that can move to where it updates itself.
 */
export const READY_MOVABLE = updatingLauncher(READY, LAUNCHER_MOVABLE);

/**
 * A Stage that waits to be started while a newer Launcher is ready.
 */
export const READY_RESTARTABLE = updatingLauncher(READY, NEWER_READY);

/**
 * How far a newer Launcher can be, on the screens a person most often sees it on, and beside a newer Stage.
 */
export const UPDATING_LAUNCHER_SCREENS: readonly HeldScreen[] = [
  {
    name: 'a download while a newer Launcher arrives',
    state: updatingLauncher(DOWNLOADING_A_THIRD, ARRIVING),
  },
  {
    name: 'a ready Stage while a newer Launcher is ready',
    state: READY_RESTARTABLE,
  },
  {
    name: 'a playing Show while a newer Launcher is ready and a newer Stage arrives',
    state: updating(updatingLauncher(PLAYING, NEWER_READY), STAGE_ARRIVING),
  },
  {
    name: 'a ready Stage in a Launcher that cannot be replaced',
    state: updatingLauncher(READY, launcherStuck('translocated')),
  },
  {
    name: 'a ready Stage in a Launcher that can move',
    state: READY_MOVABLE,
  },
  {
    name: 'a playing Show in a Launcher that can move',
    state: updatingLauncher(PLAYING, LAUNCHER_MOVABLE_HOME),
  },
  {
    name: 'a playing Show in a Launcher that can move while a newer Stage arrives',
    state: updating(updatingLauncher(PLAYING, LAUNCHER_MOVABLE_HOME), STAGE_ARRIVING),
  },
  {
    name: 'a playing Show in a Launcher that moves',
    state: updatingLauncher(PLAYING, LAUNCHER_MOVING),
  },
  {
    name: 'a Show to be started in a Launcher that moves',
    state: updatingLauncher(BEGINNING, LAUNCHER_MOVING),
  },
  {
    name: 'a ready Stage in a Launcher that has moved',
    state: moved(READY),
  },
  {
    name: 'a playing Show in a Launcher that has moved while both arrive',
    state: moved(updating(updatingLauncher(PLAYING, ARRIVING), STAGE_ARRIVING)),
  },
  {
    name: 'a playing Show in a Launcher that has moved while a newer Launcher is ready',
    state: moved(updatingLauncher(PLAYING, NEWER_READY)),
  },
  {
    name: 'a closed Stage while a newer Launcher waits for room',
    state: LOST_WAITING,
  },
  {
    name: 'a ready Stage after a newer Launcher was set aside',
    state: updatingLauncher(READY, SET_ASIDE),
  },
  {
    name: 'a ready Stage after a newer Launcher could not be put in place',
    state: updatingLauncher(READY, UNMOVED),
  },
];

/**
 * A Stage of another version than the Launcher.
 */
const MISMATCHED = running(StageRun.cases.VersionMismatch.make({}));

/**
 * The same while a newer Launcher is ready.
 */
export const MISMATCHED_READY = updatingLauncher(MISMATCHED, NEWER_READY);

/**
 * The same in a Launcher that can move to where a newer one comes.
 */
export const MISMATCHED_MOVABLE = updatingLauncher(MISMATCHED, LAUNCHER_MOVABLE_HOME);

/**
 * No Stage that fits both this kind of computer and the Launcher.
 */
const STAGE_MISSING = failed(() => {
  return VersionMissing.make({});
});

/**
 * How far a newer Launcher can be, on the two screens that only such a one helps out of.
 */
export const OLDER_LAUNCHER_SCREENS: readonly HeldScreen[] = [
  {
    name: 'a Stage of another version',
    state: MISMATCHED,
  },
  {
    name: 'a Stage of another version while a newer Launcher arrives',
    state: updatingLauncher(MISMATCHED, ARRIVING),
  },
  {
    name: 'a Stage of another version while a newer Launcher is ready',
    state: MISMATCHED_READY,
  },
  {
    name: 'a Stage of another version in a Launcher that cannot be replaced',
    state: updatingLauncher(MISMATCHED, launcherStuck('other-volume')),
  },
  {
    name: 'a Stage of another version in a Launcher that can move',
    state: MISMATCHED_MOVABLE,
  },
  {
    name: 'no Stage for this computer',
    state: STAGE_MISSING,
  },
  {
    name: 'no Stage for this computer while a newer Launcher is ready',
    state: updatingLauncher(STAGE_MISSING, NEWER_READY),
  },
  {
    name: 'no Stage for this computer while a newer Launcher waits for room',
    state: updatingLauncher(
      STAGE_MISSING,
      AppUpdateState.cases.WaitingForRoom.make({
        missing: 999_900_000,
        version: NEWER_LAUNCHER,
      }),
    ),
  },
  {
    name: 'no Stage for this computer after a newer Launcher was set aside',
    state: updatingLauncher(STAGE_MISSING, SET_ASIDE),
  },
  {
    name: 'no Stage for this computer in a build that does not update itself',
    state: updatingLauncher(STAGE_MISSING, AppUpdateState.cases.Off.make({})),
  },
];
