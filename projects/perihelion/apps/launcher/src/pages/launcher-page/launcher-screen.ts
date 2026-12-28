import type { AppUpdateState, InstallState } from '@microeinhundert/updates';
import { Function, Match, Option } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { failurePage } from '#src/pages/launcher-page/failure-page.ts';
import { failureScreen } from '#src/pages/launcher-page/failure-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { versionMismatchPage } from '#src/pages/launcher-page/older-launcher-screen.ts';
import { arrivedOf, type PageScreen, type PosterScreen, type ScreenAction, ScreenProgress, type StageKey, type StageScreen } from '#src/pages/launcher-page/screen-parts.ts';
import { SHOW_SECONDS } from '#src/pages/launcher-page/show-time.ts';

/**
 * A Stage that runs and answers.
 */
type RunningStage = (typeof StageRun.cases.Running)['Type'];

/**
 * A poster about the Stage.
 */
type StagePoster = PosterScreen<StageKey>;

/**
 * What a poster is unless it says otherwise: nothing goes on and there is nothing to press.
 */
const STILL_POSTER: Pick<StagePoster, 'actions' | 'kind' | 'progress'> = {
  actions: [],
  kind: 'poster',
  progress: ScreenProgress.cases.None.make({}),
};

/**
 * What a poster is while the Launcher or the Stage works, for a time nobody knows.
 */
const WORKING_POSTER: Pick<StagePoster, 'actions' | 'kind' | 'progress'> = {
  ...STILL_POSTER,
  progress: ScreenProgress.cases.Work.make({}),
};

/**
 * The button that closes the Stage.
 */
const CLOSE_STAGE: ScreenAction = {
  command: 'stop',
  label: 'Close the Stage',
  rank: 'quiet',
};

/**
 * The button that starts the Stage, in the words of its screen.
 */
const startWith = (label: string): readonly ScreenAction[] => {
  return [
    {
      command: 'start',
      label,
      rank: 'main',
    },
  ];
};

/**
 * The poster of a download: the Stage appears in the name as far as it has arrived.
 */
const downloadPoster = (received: number, size: number): StagePoster => {
  const arrived = arrivedOf(received, size);

  return {
    ...STILL_POSTER,
    key: 'downloading',
    light: {
      kind: 'fill',
      part: arrived.part,
    },
    progress: ScreenProgress.cases.Download.make(arrived),
    title: 'Downloading the Stage',
    words: ['You can close the Launcher at any time.', 'The download picks up where it left off.'],
  };
};

/**
 * The poster of a Stage that is looked for.
 */
const CHECKING_POSTER: StagePoster = {
  ...WORKING_POSTER,
  key: 'checking',
  light: {
    kind: 'absent',
  },
  title: 'Looking for the Stage',
  words: ['If it isn’t on this computer yet, the download starts by itself.'],
};

/**
 * The poster of a Stage that is unpacked.
 */
const UNPACKING_POSTER: StagePoster = {
  ...WORKING_POSTER,
  key: 'unpacking',
  light: {
    kind: 'packed',
  },
  title: 'Unpacking the Stage',
  words: ['Everything has arrived.', 'This can take a few minutes.'],
};

/**
 * The poster of an installed Stage. It says whose version it names, since the header may name one of the Launcher.
 */
const readyPoster = (version: string): StagePoster => {
  return {
    ...STILL_POSTER,
    actions: startWith('Start the Stage'),
    key: 'ready',
    light: {
      kind: 'lit',
    },
    title: 'The Stage is ready',
    words: [`Stage ${version} opens in its own window.`, 'You play the Show from here.'],
  };
};

/**
 * The screen of an installation, while the Stage does not run.
 */
const installScreen = (install: InstallState, launcherUpdate: AppUpdateState): StageScreen => {
  return Match.valueTags(install, {
    Checking: Function.constant(CHECKING_POSTER),
    Downloading: ({ received, size }) => {
      return downloadPoster(received, size);
    },
    Failed: ({ failure }) => {
      return failureScreen(failure, launcherUpdate);
    },
    Installed: ({ version }) => {
      return readyPoster(version);
    },
    Unpacking: Function.constant(UNPACKING_POSTER),
  });
};

/**
 * The poster of a Stage that starts, whose light comes up.
 */
const STARTING_POSTER: StagePoster = {
  ...WORKING_POSTER,
  actions: [
    {
      ...CLOSE_STAGE,
      label: 'Cancel',
    },
  ],
  key: 'starting',
  light: {
    kind: 'rising',
  },
  title: 'Starting the Stage',
  words: ['It opens in its own window.', 'The first start takes longer, up to three minutes.'],
};

/**
 * The warning of flashing light, which stands before the Show and takes the page for itself.
 */
const FLASH_WARNING_PAGE: PageScreen<StageKey> = {
  actions: [
    {
      command: 'soften',
      label: 'Play with softened flashes',
      rank: 'main',
    },
    {
      command: 'flash',
      label: 'Play with full flashes',
      rank: 'other',
    },
    CLOSE_STAGE,
  ],
  caption: Option.none(),
  facts: [['Strobes flash across the whole Hall, up to 3 times a second.'], ['Softened, the strobes only glow.', 'That lowers the risk, but doesn’t remove it.']],
  key: 'flash-warning',
  kind: 'page',
  lead: ['Flashing lights can set off seizures in people with photosensitive epilepsy.'],
  light: {
    kind: 'unlit',
  },
  note: Option.none(),
  title: ['This Show has', 'flashing lights'],
  tone: 'warning',
};

/**
 * The poster of a Stage that is gone without the Launcher having closed it: the person closed its window, or it ended
 * or stopped answering by itself. Which of them it was is not known, so the poster claims none, and its light is low
 * and not out.
 */
const LOST_POSTER: StagePoster = {
  ...STILL_POSTER,
  actions: startWith('Start it again'),
  key: 'lost',
  light: {
    kind: 'low',
  },
  title: 'The Stage is no longer running',
  words: ['Its window was closed, or it stopped answering.', 'Start it again, and the Show plays from the beginning.'],
};

/**
 * The page of a Stage that found something else in its place: most likely another Stage, started from the project or
 * left over from a Launcher that was ended by force.
 */
const PORT_TAKEN_PAGE: PageScreen<StageKey> = failurePage({
  actions: startWith('Start the Stage'),
  help: [['Close the other Stage, then start this one.']],
  key: 'port-taken',
  title: ['Another Stage', 'seems to be open'],
  what: 'It was started without this Launcher, or is left over from last time.',
});

/**
 * What a Show has of its own beside how far it is.
 */
interface ShowPart extends Pick<StagePoster, 'actions' | 'title' | 'words'> {
  readonly lightKind: 'line' | 'line-low';
}

/**
 * What a Show has of its own while it plays.
 */
const PLAYING: ShowPart = {
  actions: [
    {
      command: 'pause',
      label: 'Pause',
      rank: 'main',
    },
    CLOSE_STAGE,
  ],
  lightKind: 'line',
  title: 'The Show is playing',
  words: ['Watch it in the Stage’s window.', 'When it ends, it starts over.'],
};

/**
 * What a Show has of its own while it rests.
 */
const PAUSED: ShowPart = {
  actions: [
    {
      command: 'play',
      label: 'Play',
      rank: 'main',
    },
    CLOSE_STAGE,
  ],
  lightKind: 'line-low',
  title: 'The Show is paused',
  words: ['Press play to go on from here, or pick another moment on the line.'],
};

/**
 * The screen of a Stage that runs and answers.
 */
const runningScreen = ({ isFlashWarningGiven, isPlaying, seconds }: RunningStage): StageScreen => {
  if (!isFlashWarningGiven) {
    return FLASH_WARNING_PAGE;
  }

  const { lightKind, ...show } = isPlaying ? PLAYING : PAUSED;

  return {
    ...STILL_POSTER,
    ...show,
    key: 'running',
    light: {
      kind: lightKind,
      part: seconds / SHOW_SECONDS,
    },
    progress: ScreenProgress.cases.Show.make({
      seconds,
    }),
  };
};

/**
 * The poster of a Stage that was asked to close and has not yet.
 */
const CLOSING_POSTER: StagePoster = {
  ...WORKING_POSTER,
  key: 'closing',
  light: {
    kind: 'falling',
  },
  title: 'Closing the Stage',
  words: ['Its window closes too.', 'You can start it again from here.'],
};

/**
 * What the page itself knows of the Stage beside the Launcher: whether it was asked to close, last of all commands.
 */
export interface AskedOfStage {
  readonly isStopAsked: boolean;
}

/**
 * What there is to show of the Stage: what it does where there is something to say of that, and otherwise how far its
 * installation is. Where only a newer Launcher helps, it says how far that one is.
 */
export const launcherScreen = ({ install, launcherUpdate, run }: Pick<LauncherSnapshot, 'install' | 'launcherUpdate' | 'run'>, { isStopAsked }: AskedOfStage): StageScreen => {
  if (isStopAsked && StageRun.isAnyOf(['Running', 'Starting'])(run)) {
    return CLOSING_POSTER;
  }

  return Match.valueTags(run, {
    Lost: Function.constant(LOST_POSTER),
    PortTaken: Function.constant(PORT_TAKEN_PAGE),
    Running: runningScreen,
    Starting: Function.constant(STARTING_POSTER),
    Stopped: () => {
      return installScreen(install, launcherUpdate);
    },
    VersionMismatch: () => {
      return versionMismatchPage(launcherUpdate);
    },
  });
};
