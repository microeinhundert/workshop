import { AppUpdateState, type InstallFailure, InstallState, VersionNumber } from '@microeinhundert/updates';
import { Array, Struct } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import type { LauncherScreen, StageScreen } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * A Stage that does not run.
 */
export const STOPPED = StageRun.cases.Stopped.make({});

/**
 * An installed Stage that does not run, in a Launcher that knows of no newer one.
 */
const RESTING: Pick<LauncherSnapshot, 'install' | 'launcherUpdate' | 'run'> = {
  install: InstallState.cases.Installed.make({
    version: VersionNumber.make('1.4.0'),
  }),
  launcherUpdate: AppUpdateState.cases.Idle.make({}),
  run: STOPPED,
};

/**
 * The screen of an installed Stage that rests, but for what is changed.
 */
export const screenWhere = (changed: Partial<typeof RESTING>, isStopAsked = false): StageScreen => {
  return launcherScreen(
    {
      ...RESTING,
      ...changed,
    },
    {
      isStopAsked,
    },
  );
};

/**
 * The screen of an installation while no Stage runs.
 */
export const screenOfInstall = (install: InstallState): StageScreen => {
  return screenWhere({
    install,
  });
};

/**
 * The screen of an installation that ended in the failure.
 */
export const screenOfFailure = (failure: InstallFailure): StageScreen => {
  return screenOfInstall(
    InstallState.cases.Failed.make({
      failure,
    }),
  );
};

/**
 * The screen of an installed Stage.
 */
export const screenOfRun = (run: StageRun): StageScreen => {
  return screenWhere({
    run,
  });
};

/**
 * The screen of a Stage that runs, paused unless it plays.
 */
export const screenOfRunning = (isFlashWarningGiven: boolean, isPlaying = false): StageScreen => {
  return screenOfRun(
    StageRun.cases.Running.make({
      isFlashWarningGiven,
      isPlaying,
      seconds: 36,
    }),
  );
};

/**
 * The commands a screen offers, in their order.
 */
export const commandsOf = ({ actions }: LauncherScreen): readonly string[] => {
  return Array.map(actions, Struct.get('command'));
};

/**
 * Every sentence of a screen but its title.
 */
export const wordsOf = (screen: LauncherScreen): string => {
  if (screen.kind !== 'poster') {
    return Array.join([...screen.lead, ...Array.flatten(screen.facts)], ' ');
  }

  return Array.join(screen.words, ' ');
};
