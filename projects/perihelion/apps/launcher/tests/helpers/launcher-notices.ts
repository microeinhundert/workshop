import { AppUpdateState, UpdateState, VersionNumber } from '@microeinhundert/updates';

import type { ScreenAction } from '#src/pages/launcher-page/screen-parts.ts';
import { NEWER_LAUNCHER } from '#tests/helpers/launcher-updates.ts';

/**
 * A newer Launcher that is ready.
 */
export const LAUNCHER_READY = AppUpdateState.cases.Ready.make({
  version: NEWER_LAUNCHER,
});

/**
 * A newer Launcher that is downloaded.
 */
export const LAUNCHER_ARRIVING = AppUpdateState.cases.Downloading.make({
  received: 60_000_000,
  size: 120_000_000,
  version: NEWER_LAUNCHER,
});

/**
 * A Launcher whose newer one did not work, so that it was put back.
 */
export const LAUNCHER_SET_ASIDE = AppUpdateState.cases.SetAside.make({
  inUse: VersionNumber.make('0.1.0'),
  reason: 'failed',
  version: NEWER_LAUNCHER,
});

/**
 * A Launcher whose newer one the system did not let into its place.
 */
export const LAUNCHER_UNMOVED = AppUpdateState.cases.SetAside.make({
  inUse: VersionNumber.make('0.1.0'),
  reason: 'unmoved',
  version: NEWER_LAUNCHER,
});

/**
 * A Launcher whose build names no place to find a newer one.
 */
export const LAUNCHER_OFF = AppUpdateState.cases.Off.make({});

/**
 * A Launcher that looks for a newer one.
 */
export const LAUNCHER_CHECKING = AppUpdateState.cases.Checking.make({});

/**
 * A newer Stage that is ready to start.
 */
export const STAGE_READY = UpdateState.cases.Ready.make({
  version: VersionNumber.make('1.5.0'),
});

/**
 * A Stage for which the build names no place to find a newer one.
 */
export const STAGE_OFF = UpdateState.cases.Off.make({});

/**
 * The button that restarts the Launcher.
 */
export const RESTART: ScreenAction = {
  command: 'restart',
  label: 'Restart to update',
  rank: 'main',
};

/**
 * The button that moves the Launcher to where it can update itself.
 */
export const MOVE: ScreenAction = {
  command: 'move',
  label: 'Move to Applications',
  rank: 'main',
};
