import { AppUpdateState, type InstallFailure, InstallState, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Function, Option } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import type { HeldState } from '#tests/stand-in/stand-in-services.ts';

/**
 * Makes the state a stand-in is held in, a failure in it anew each time.
 */
export type HeldStateMaker = () => typeof HeldState.Type;

/**
 * A screen about the Stage: its name, and the state that shows it.
 */
export interface HeldScreen {
  readonly name: string;
  readonly state: HeldStateMaker;
}

/**
 * An installed Stage, in as long a version as there may be.
 */
export const INSTALLED = InstallState.cases.Installed.make({
  version: VersionNumber.make('10.20.30'),
});

/**
 * A newer Stage, in as long a version as there may be.
 */
export const NEWER_STAGE = VersionNumber.make('10.21.30');

/**
 * A newer Launcher, in as long a version as there may be.
 */
export const NEWER_LAUNCHER = VersionNumber.make('10.21.31');

/**
 * A Launcher that lies where it was, and nothing newer that is known of.
 */
const NOTHING_NEWER = {
  hasMoved: false,
  launcherUpdate: AppUpdateState.cases.Idle.make({}),
  update: UpdateState.cases.Idle.make({}),
};

/**
 * What the Launcher knows of the Opening beside the Stage: whether it plays, and how its voice is.
 */
type HeldOpening = Pick<typeof HeldState.Type, 'isOpeningPlayed' | 'voice'>;

/**
 * An Opening that plays before a Show, whose voice has what it needs.
 */
const PLAYED: HeldOpening = {
  isOpeningPlayed: true,
  voice: 'ready',
};

/**
 * An installation while no Stage runs.
 */
export const installing = (install: InstallState): HeldStateMaker => {
  return Function.constant({
    ...NOTHING_NEWER,
    ...PLAYED,
    install,
    run: StageRun.cases.Stopped.make({}),
  });
};

/**
 * An installed Stage in this state.
 */
export const running = (run: StageRun, opening = PLAYED): HeldStateMaker => {
  return Function.constant({
    ...NOTHING_NEWER,
    ...opening,
    install: INSTALLED,
    run,
  });
};

/**
 * The same while an update of the Stage is that far.
 */
export const updating = (state: HeldStateMaker, update: UpdateState): HeldStateMaker => {
  return () => {
    return {
      ...state(),
      update,
    };
  };
};

/**
 * The same while an update of the Launcher itself is that far.
 */
export const updatingLauncher = (state: HeldStateMaker, launcherUpdate: AppUpdateState): HeldStateMaker => {
  return () => {
    return {
      ...state(),
      launcherUpdate,
    };
  };
};

/**
 * The same in a Launcher that has moved to where it lies.
 */
export const moved = (state: HeldStateMaker): HeldStateMaker => {
  return () => {
    return {
      ...state(),
      hasMoved: true,
    };
  };
};

/**
 * The same once the newer Stage is there, which is the newest installed one from then on.
 */
export const updated = (state: HeldStateMaker): HeldStateMaker => {
  return () => {
    return {
      ...state(),
      install: InstallState.cases.Installed.make({
        version: NEWER_STAGE,
      }),
      update: UpdateState.cases.Ready.make({
        version: NEWER_STAGE,
      }),
    };
  };
};

/**
 * An installation that ended in the failure.
 */
export const failed = (failure: () => InstallFailure): HeldStateMaker => {
  return () => {
    return {
      ...NOTHING_NEWER,
      ...PLAYED,
      install: InstallState.cases.Failed.make({
        failure: failure(),
      }),
      run: StageRun.cases.Stopped.make({}),
    };
  };
};

/**
 * A Stage whose Show is near its end.
 */
export const showing = (isFlashWarningGiven: boolean, isPlaying: boolean): HeldStateMaker => {
  return running(
    StageRun.cases.Running.make({
      isFlashWarningGiven,
      isPlaying,
      seconds: 80,
    }),
  );
};

/**
 * A Stage that waits at the beginning of its Show.
 */
export const beginning = (isOpeningPlayed: boolean): HeldStateMaker => {
  return running(
    StageRun.cases.Running.make({
      isFlashWarningGiven: true,
      isPlaying: false,
      seconds: 0,
    }),
    {
      isOpeningPlayed,
      voice: 'ready',
    },
  );
};

/**
 * A Stage whose Opening is a little further than its middle.
 */
export const opening = (isPlaying: boolean, voice: HeldOpening['voice']): HeldStateMaker => {
  return running(
    StageRun.cases.Running.make({
      isFlashWarningGiven: true,
      isPlaying,
      openingSecondsLeft: Option.some(11),
      seconds: 0,
    }),
    {
      isOpeningPlayed: true,
      voice,
    },
  );
};

/**
 * A download that has come a third of the way.
 */
export const DOWNLOADING_A_THIRD = installing(
  InstallState.cases.Downloading.make({
    received: 37_700_000_000,
    size: 110_800_000_000,
  }),
);

/**
 * A download with the longest amounts there are.
 */
export const DOWNLOADING = installing(
  InstallState.cases.Downloading.make({
    received: 108_800_000_000,
    size: 110_800_000_000,
  }),
);

/**
 * A Stage that waits to be started.
 */
export const READY = installing(INSTALLED);

/**
 * A Stage that is gone without the Launcher having closed it.
 */
export const LOST = running(StageRun.cases.Lost.make({}));

/**
 * Something else in the Stage's place.
 */
export const PORT_TAKEN = running(StageRun.cases.PortTaken.make({}));

/**
 * A Stage that waits for the answer to its warning.
 */
export const WARNING = showing(false, false);

/**
 * A Stage whose Show can be started, with the Opening before it.
 */
export const BEGINNING = beginning(true);

/**
 * A Stage whose Opening plays.
 */
export const OPENING = opening(true, 'ready');

/**
 * A Stage whose Show plays.
 */
export const PLAYING = showing(true, true);

/**
 * A Stage that has closed while a newer one is unpacked.
 */
export const LOST_UNPACKING = updating(
  LOST,
  UpdateState.cases.Unpacking.make({
    version: NEWER_STAGE,
  }),
);

/**
 * A Stage that has closed while the disk has no room for a newer Launcher, in the longest words the notice has.
 */
export const LOST_WAITING = updatingLauncher(
  LOST,
  AppUpdateState.cases.WaitingForRoom.make({
    missing: 999_900_000,
    version: NEWER_LAUNCHER,
  }),
);
