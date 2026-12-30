import { AppUpdateState, type InstallFailure, InstallState, VersionNumber } from '@microeinhundert/updates';
import { Array, Struct } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { launcherScreen, type PageOfStage } from '#src/pages/launcher-page/launcher-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import type { LauncherScreen, StageScreen } from '#src/pages/launcher-page/screen-parts.ts';
import { UNTOUCHED_SHOW } from '#src/pages/launcher-page/show-screens.ts';

/**
 * What the Launcher knows of the Opening beside the Stage.
 */
type OpeningSnapshot = Pick<LauncherSnapshot, 'isOpeningPlayed' | 'voice'>;

/**
 * A Stage that does not run.
 */
export const STOPPED = StageRun.cases.Stopped.make({});

/**
 * What the Launcher knows of the Opening: it plays before a Show, and its voice has what it needs.
 */
export const PLAYED: OpeningSnapshot = {
  isOpeningPlayed: true,
  voice: 'ready',
};

/**
 * A page on which nothing was pressed or typed.
 */
const UNTOUCHED: PageOfStage = {
  isStopAsked: false,
  show: UNTOUCHED_SHOW,
};

/**
 * An installed Stage that does not run, in a Launcher that knows of no newer one, with an Opening that plays.
 */
const RESTING: Pick<LauncherSnapshot, 'install' | 'isOpeningPlayed' | 'launcherUpdate' | 'run' | 'voice'> = {
  ...PLAYED,
  install: InstallState.cases.Installed.make({
    version: VersionNumber.make('1.4.0'),
  }),
  launcherUpdate: AppUpdateState.cases.Idle.make({}),
  run: STOPPED,
};

/**
 * The screen of an installed Stage that rests, but for what is changed,
 * on a page nobody has touched but to close the Stage where that is said.
 */
export const screenWhere = (changed: Partial<typeof RESTING>, isStopAsked = false): StageScreen => {
  return launcherScreen(
    {
      ...RESTING,
      ...changed,
    },
    {
      ...UNTOUCHED,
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
 * The screen of an installed Stage, with an Opening that plays and a page nobody has touched unless they are given.
 */
export const screenOfRun = (run: StageRun, opening: OpeningSnapshot = PLAYED, page: Partial<PageOfStage> = {}): StageScreen => {
  return launcherScreen(
    {
      ...RESTING,
      ...opening,
      run,
    },
    {
      ...UNTOUCHED,
      ...page,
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
