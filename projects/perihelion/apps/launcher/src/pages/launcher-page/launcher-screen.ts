import { Function, Match } from 'effect';

import type { InstallState } from '#src/features/install/model/install-state.ts';
import type { StageRun } from '#src/features/playback/model/stage-run.ts';
import { failureScreen } from '#src/pages/launcher-page/failure-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { amountsUpTo, DARK_SCREEN, type LauncherScreen, type ScreenAction, ScreenLine } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * A Stage that runs and answers.
 */
type RunningStage = (typeof StageRun.cases.Running)['Type'];

/**
 * The button that closes the Stage.
 */
const CLOSE_STAGE: ScreenAction = {
  command: 'stop',
  isMain: false,
  label: 'Close the Stage',
};

/**
 * The button that starts the Stage, in the words of its screen.
 */
const startWith = (label: string): readonly ScreenAction[] => {
  return [
    {
      command: 'start',
      isMain: true,
      label,
    },
  ];
};

/**
 * The screen of a download: the picture lights up as far as it is.
 */
const downloadScreen = (received: number, size: number): LauncherScreen => {
  const part = received / size;
  const amount = amountsUpTo(size);

  return {
    ...DARK_SCREEN,
    key: 'downloading',
    line: ScreenLine.cases.Download.make({
      amount: `${amount(received)} of ${amount(size)}`,
      part,
      percent: `${Math.floor(part * 100)}%`,
    }),
    lit: part,
    text: 'You can close the Launcher at any time. It goes on from here the next time you open it.',
    title: 'Downloading the Stage',
  };
};

/**
 * The screen of an installation, while the Stage does not run.
 */
const installScreen = Match.typeTags<InstallState, LauncherScreen>()({
  Checking: () => {
    return {
      ...DARK_SCREEN,
      key: 'checking',
      line: ScreenLine.cases.Work.make({}),
      text: 'If it is not on this computer yet, the Launcher downloads it.',
      title: 'Looking for the Stage',
    };
  },
  Downloading: ({ received, size }) => {
    return downloadScreen(received, size);
  },
  Failed: ({ failure }) => {
    return failureScreen(failure);
  },
  Installed: ({ version }) => {
    return {
      ...DARK_SCREEN,
      actions: startWith('Start the Stage'),
      key: 'ready',
      lit: 1,
      text: `Version ${version} opens in a window of its own, and you play the Show from here.`,
      title: 'The Stage is ready',
    };
  },
  Unpacking: () => {
    return {
      ...DARK_SCREEN,
      key: 'unpacking',
      line: ScreenLine.cases.Work.make({}),
      lit: 1,
      text: 'Everything has arrived. This can take a few minutes.',
      title: 'Unpacking the Stage',
    };
  },
});

/**
 * The screen of a Stage that starts.
 */
const STARTING_SCREEN: LauncherScreen = {
  ...DARK_SCREEN,
  actions: [
    {
      ...CLOSE_STAGE,
      label: 'Cancel',
    },
  ],
  key: 'starting',
  line: ScreenLine.cases.Work.make({}),
  lit: 1,
  text: 'It opens in a window of its own. The first start takes longer, up to three minutes.',
  title: 'Starting the Stage',
};

/**
 * The warning of flashing light, which stands before the Show.
 */
const FLASH_WARNING_SCREEN: LauncherScreen = {
  ...DARK_SCREEN,
  actions: [
    {
      command: 'soften',
      isMain: true,
      label: 'Play with softened flashes',
    },
    {
      command: 'flash',
      isMain: false,
      label: 'Play with full flashes',
    },
    CLOSE_STAGE,
  ],
  key: 'flash-warning',
  text: 'Strobes flash across the whole Hall, up to 3 times a second. Flashing lights can set off seizures in people with photosensitive epilepsy.',
  title: 'This Show has flashing lights',
};

/**
 * The screen of a Stage that is gone without the Launcher having closed it: the person closed its window, or it ended
 * or stopped answering by itself. Which of them it was is not known, so the screen claims none.
 */
const LOST_SCREEN: LauncherScreen = {
  ...DARK_SCREEN,
  actions: startWith('Start it again'),
  key: 'lost',
  text: 'Its window was closed, or it no longer answers. You can start it again, and the Show begins from its start.',
  title: 'The Stage is no longer running',
};

/**
 * The screen of a Stage that found something else in its place: most likely another Stage, started from the project or
 * left over from a Launcher that was ended by force.
 */
const PORT_TAKEN_SCREEN: LauncherScreen = {
  ...DARK_SCREEN,
  actions: startWith('Start the Stage'),
  key: 'port-taken',
  text: 'It was started without this Launcher, or is left over from the last time. Close the other Stage, then start this one.',
  title: 'Another Stage seems to be open',
};

/**
 * The screen of a Stage of another version. The step that helps is outside the Launcher, so its button is not the main
 * one.
 */
const VERSION_MISMATCH_SCREEN: LauncherScreen = {
  ...DARK_SCREEN,
  actions: [
    {
      command: 'start',
      isMain: false,
      label: 'Try again',
    },
  ],
  key: 'version-mismatch',
  text: 'They come from different versions, so the Launcher closed the Stage. Get the newest Launcher, and start the Stage from there.',
  title: 'The Stage and the Launcher do not match',
};

/**
 * The screen of a Stage that runs and answers.
 */
const runningScreen = ({ isFlashWarningGiven, isPlaying, seconds }: RunningStage): LauncherScreen => {
  if (!isFlashWarningGiven) {
    return FLASH_WARNING_SCREEN;
  }

  return {
    ...DARK_SCREEN,
    actions: [CLOSE_STAGE],
    key: 'running',
    line: ScreenLine.cases.Show.make({
      isPlaying,
      seconds,
    }),
    lit: 1,
    text: 'You see it in the window of the Stage. It begins again at its end.',
    title: isPlaying ? 'The Show is playing' : 'The Show is paused',
  };
};

/**
 * What the page shows for what the Launcher knows: the Stage where there is something to say of it, and otherwise how
 * far its installation is.
 */
export const launcherScreen = ({ install, run }: LauncherSnapshot): LauncherScreen => {
  return Match.valueTags(run, {
    Lost: Function.constant(LOST_SCREEN),
    PortTaken: Function.constant(PORT_TAKEN_SCREEN),
    Running: runningScreen,
    Starting: Function.constant(STARTING_SCREEN),
    Stopped: () => {
      return installScreen(install);
    },
    VersionMismatch: Function.constant(VERSION_MISMATCH_SCREEN),
  });
};
