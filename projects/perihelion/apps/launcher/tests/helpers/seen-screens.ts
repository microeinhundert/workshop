import { Array, Struct } from 'effect';

import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import type { LauncherScreen, StageScreen } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * A Stage that does not run.
 */
export const STOPPED = StageRun.cases.Stopped.make({});

/**
 * The screen of an installation while no Stage runs.
 */
export const screenOfInstall = (install: InstallState): StageScreen => {
  return launcherScreen(
    {
      install,
      run: STOPPED,
    },
    {
      isStopAsked: false,
    },
  );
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
  return launcherScreen(
    {
      install: InstallState.cases.Installed.make({
        version: StageVersion.make('1.4.0'),
      }),
      run,
    },
    {
      isStopAsked: false,
    },
  );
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
