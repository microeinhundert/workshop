import type { AppUpdateState, InstallState } from '@microeinhundert/updates';
import { Function, Match } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { failurePage } from '#src/pages/launcher-page/failure-page.ts';
import { failureScreen } from '#src/pages/launcher-page/failure-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { versionMismatchPage } from '#src/pages/launcher-page/older-launcher-screen.ts';
import { arrivedOf, type PageScreen, type PosterScreen, type ScreenAction, ScreenProgress, type StageKey, type StageScreen } from '#src/pages/launcher-page/screen-parts.ts';
import { CLOSE_STAGE, type PageOfShow, runningScreen } from '#src/pages/launcher-page/show-screens.ts';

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
  words: ['Its window was closed, or it stopped answering.', 'Start it again, and the Show begins anew.'],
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
 * What the page itself knows of the Stage beside the Launcher: whether it was asked to close, last of all commands, and
 * what it knows of its Show.
 */
export interface PageOfStage {
  readonly isStopAsked: boolean;
  readonly show: PageOfShow;
}

/**
 * What there is to show of the Stage: what it does where there is something to say of that, and otherwise how far its
 * installation is. Where only a newer Launcher helps, it says how far that one is.
 */
export const launcherScreen = (snapshot: Pick<LauncherSnapshot, 'install' | 'isOpeningPlayed' | 'launcherUpdate' | 'run' | 'voice'>, { isStopAsked, show }: PageOfStage): StageScreen => {
  const { install, launcherUpdate, run } = snapshot;

  if (isStopAsked && StageRun.isAnyOf(['Running', 'Starting'])(run)) {
    return CLOSING_POSTER;
  }

  return Match.valueTags(run, {
    Lost: Function.constant(LOST_POSTER),
    PortTaken: Function.constant(PORT_TAKEN_PAGE),
    Running: (stage) => {
      return runningScreen(stage, snapshot, show);
    },
    Starting: Function.constant(STARTING_POSTER),
    Stopped: () => {
      return installScreen(install, launcherUpdate);
    },
    VersionMismatch: () => {
      return versionMismatchPage(launcherUpdate);
    },
  });
};
