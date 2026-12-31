import { type ApplicationsPlace, AppUpdateState, type PlaceFault } from '@microeinhundert/updates';
import { Option } from 'effect';

import { LauncherNotMoved, LauncherPlaceTaken } from '#src/features/launcher-update/model/launcher-update-failures.ts';

/**
 * A Launcher that cannot be replaced where it is for this reason,
 * and the folder of apps it could move to, none where none is named.
 */
export const launcherStuck = (fault: PlaceFault, to?: ApplicationsPlace, isUnderWay = false): AppUpdateState => {
  return AppUpdateState.cases.NotPossible.make({
    fault,
    move: Option.map(Option.fromUndefinedOr(to), (place) => {
      return {
        isUnderWay,
        to: place,
      };
    }),
  });
};

/**
 * A Launcher that macOS runs from a temporary place, and that can move to the Applications folder.
 */
export const LAUNCHER_MOVABLE = launcherStuck('translocated', 'shared');

/**
 * The same while it moves.
 */
export const LAUNCHER_MOVING = launcherStuck('translocated', 'shared', true);

/**
 * The same on another disk, in an account that may put apps into its own folder alone: the longest words there are.
 */
export const LAUNCHER_MOVABLE_HOME = launcherStuck('other-volume', 'home');

/**
 * Whether a Launcher that cannot update may move into the folder of the Mac.
 */
const movesToSharedFolder = (update: AppUpdateState): update is typeof AppUpdateState.cases.NotPossible.Type => {
  return (
    AppUpdateState.guards.NotPossible(update) &&
    Option.exists(update.move, ({ to }) => {
      return to === 'shared';
    })
  );
};

/**
 * Why a stand-in refuses to move, so that a screen can show either reason: the
 * folder of the Mac has another Launcher, and into the person's own the move fails.
 */
export const moveRefusalOf = (update: AppUpdateState): LauncherNotMoved | LauncherPlaceTaken => {
  if (movesToSharedFolder(update)) {
    return LauncherPlaceTaken.make({});
  }

  return LauncherNotMoved.make({});
};
