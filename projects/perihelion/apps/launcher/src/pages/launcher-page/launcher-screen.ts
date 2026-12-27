import { Function, Match } from 'effect';

import type { InstallState } from '#src/features/install/model/install-state.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { failureScreen } from '#src/pages/launcher-page/failure-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { amountsUpTo, DARK_SCREEN, type LauncherScreen, type ScreenAction, ScreenProgress } from '#src/pages/launcher-page/screen-parts.ts';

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
 * The screen of a download: the Stage appears in the name as far as it has arrived.
 */
const downloadScreen = (received: number, size: number): LauncherScreen => {
  const part = received / size;
  const amount = amountsUpTo(size);

  return {
    ...DARK_SCREEN,
    key: 'downloading',
    light: 'arriving',
    lit: part,
    progress: ScreenProgress.cases.Download.make({
      amount: `${amount(received)} of ${amount(size)}`,
      part,
      percent: `${Math.floor(part * 100)}%`,
    }),
    text: 'You can close the Launcher at any time. The download picks up where it left off.',
    title: ['Downloading', 'the Stage'],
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
      light: 'absent',
      progress: ScreenProgress.cases.Work.make({}),
      text: 'If it isn’t on this computer yet, the download starts by itself.',
      title: ['Looking for', 'the Stage'],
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
      light: 'full',
      text: `Version ${version} opens in its own window. You play the Show from here.`,
      title: ['The Stage', 'is ready'],
    };
  },
  Unpacking: () => {
    return {
      ...DARK_SCREEN,
      key: 'unpacking',
      light: 'packed',
      progress: ScreenProgress.cases.Work.make({}),
      text: 'Everything has arrived. This can take a few minutes.',
      title: ['Unpacking', 'the Stage'],
    };
  },
});

/**
 * The screen of a Stage that starts, whose light comes up.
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
  light: 'rising',
  progress: ScreenProgress.cases.Work.make({}),
  text: 'It opens in its own window. The first start takes longer, up to three minutes.',
  title: ['Starting', 'the Stage'],
};

/**
 * The warning of flashing light, which stands before the Show and takes the poster for itself.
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
  light: 'aside',
  text: 'Flashing lights can set off seizures in people with photosensitive epilepsy. Strobes flash across the whole Hall, up to 3 times a second. Softened, the strobes only glow. That lowers the risk, but doesn’t remove it.',
  title: ['This Show has', 'flashing lights'],
};

/**
 * The screen of a Stage that is gone without the Launcher having closed it: the person closed its window, or it ended
 * or stopped answering by itself. Which of them it was is not known, so the screen claims none, and its light is low
 * and not out.
 */
const LOST_SCREEN: LauncherScreen = {
  ...DARK_SCREEN,
  actions: startWith('Start it again'),
  key: 'lost',
  light: 'low',
  text: 'Its window was closed, or it stopped answering. Start it again, and the Show plays from the beginning.',
  title: ['The Stage is', 'no longer running'],
};

/**
 * The screen of a Stage that found something else in its place: most likely another Stage, started from the project or
 * left over from a Launcher that was ended by force.
 */
const PORT_TAKEN_SCREEN: LauncherScreen = {
  ...DARK_SCREEN,
  actions: startWith('Start the Stage'),
  key: 'port-taken',
  text: 'It was started without this Launcher, or is left over from last time. Close the other Stage, then start this one.',
  title: ['Another Stage', 'seems to be open'],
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
  title: ['The Stage doesn’t', 'match this Launcher'],
};

/**
 * The words of a Show that can play, and how bright the name is above them.
 */
const showWords = (isPlaying: boolean): Pick<LauncherScreen, 'light' | 'text' | 'title'> => {
  if (isPlaying) {
    return {
      light: 'full',
      text: 'Watch it in the Stage’s window. When it ends, it starts over.',
      title: ['The Show', 'is playing'],
    };
  }

  return {
    light: 'low',
    text: 'Press play to go on from here, or pick another moment on the line.',
    title: ['The Show', 'is paused'],
  };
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
    ...showWords(isPlaying),
    actions: [CLOSE_STAGE],
    key: 'running',
    progress: ScreenProgress.cases.Show.make({
      isPlaying,
      seconds,
    }),
  };
};

/**
 * The screen of a Stage that was asked to close and has not yet.
 */
const CLOSING_SCREEN: LauncherScreen = {
  ...DARK_SCREEN,
  key: 'closing',
  light: 'falling',
  progress: ScreenProgress.cases.Work.make({}),
  text: 'Its window closes too. You can start it again from here.',
  title: ['Closing', 'the Stage'],
};

/**
 * What the page itself knows beside the Launcher: whether the Stage was asked to close, last of all commands.
 */
interface AskedOfStage {
  readonly isStopAsked: boolean;
}

/**
 * What the page shows for what the Launcher knows: the Stage where there is something to say of it, and otherwise how
 * far its installation is.
 */
export const launcherScreen = ({ install, run }: LauncherSnapshot, { isStopAsked }: AskedOfStage): LauncherScreen => {
  if (isStopAsked && StageRun.isAnyOf(['Running', 'Starting'])(run)) {
    return CLOSING_SCREEN;
  }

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
