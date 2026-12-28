import { Function, Match } from 'effect';

import type { InstallState } from '#src/features/install/model/install-state.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { failurePage, failureScreen } from '#src/pages/launcher-page/failure-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { amountsUpTo, type PageScreen, type PosterScreen, type ScreenAction, ScreenProgress, type StageKey, type StageScreen } from '#src/pages/launcher-page/screen-parts.ts';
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
  const part = received / size;
  const amount = amountsUpTo(size);

  return {
    ...STILL_POSTER,
    key: 'downloading',
    light: {
      kind: 'fill',
      part,
    },
    progress: ScreenProgress.cases.Download.make({
      amount: `${amount(received)} of ${amount(size)}`,
      part,
      percent: `${Math.floor(part * 100)}%`,
    }),
    title: 'Downloading the Stage',
    words: ['You can close the Launcher at any time.', 'The download picks up where it left off.'],
  };
};

/**
 * The screen of an installation, while the Stage does not run.
 */
const installScreen = Match.typeTags<InstallState, StageScreen>()({
  Checking: () => {
    return {
      ...WORKING_POSTER,
      key: 'checking',
      light: {
        kind: 'absent',
      },
      title: 'Looking for the Stage',
      words: ['If it isn’t on this computer yet, the download starts by itself.'],
    };
  },
  Downloading: ({ received, size }) => {
    return downloadPoster(received, size);
  },
  Failed: ({ failure }) => {
    return failureScreen(failure);
  },
  Installed: ({ version }) => {
    return {
      ...STILL_POSTER,
      actions: startWith('Start the Stage'),
      key: 'ready',
      light: {
        kind: 'lit',
      },
      title: 'The Stage is ready',
      words: [`Version ${version} opens in its own window.`, 'You play the Show from here.'],
    };
  },
  Unpacking: () => {
    return {
      ...WORKING_POSTER,
      key: 'unpacking',
      light: {
        kind: 'packed',
      },
      title: 'Unpacking the Stage',
      words: ['Everything has arrived.', 'This can take a few minutes.'],
    };
  },
});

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
  help: ['Close the other Stage, then start this one.'],
  key: 'port-taken',
  title: ['Another Stage', 'seems to be open'],
  what: 'It was started without this Launcher, or is left over from last time.',
});

/**
 * The page of a Stage of another version. The step that helps is outside the Launcher, so its button is not the main
 * one.
 */
const VERSION_MISMATCH_PAGE: PageScreen<StageKey> = failurePage({
  actions: [
    {
      command: 'start',
      label: 'Try again',
      rank: 'other',
    },
  ],
  help: ['Get the newest Launcher, and start the Stage from there.'],
  key: 'version-mismatch',
  title: ['The Stage doesn’t', 'match this Launcher'],
  what: 'They come from different versions, so the Launcher closed the Stage.',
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
 * installation is.
 */
export const launcherScreen = (snapshot: Omit<LauncherSnapshot, 'reports'>, { isStopAsked, show }: PageOfStage): StageScreen => {
  const { install, run } = snapshot;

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
      return installScreen(install);
    },
    VersionMismatch: Function.constant(VERSION_MISMATCH_PAGE),
  });
};
