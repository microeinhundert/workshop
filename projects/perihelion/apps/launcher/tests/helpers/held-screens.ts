import { Array, Function, Option } from 'effect';

import { ArchiveDamaged, DiskFull, type InstallFailure, LibraryUnusable, ReleaseMissing, ReleasesUntrusted, SourceUnknown, SourceUnreachable } from '#src/features/install/model/install-failures.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import type { HeldState } from '#tests/stand-in/stand-in-services.ts';

/**
 * Makes the state a stand-in is held in, a failure in it anew each time.
 */
export type HeldStateMaker = () => typeof HeldState.Type;

/**
 * A screen about the Stage: its name, and the state that shows it.
 */
interface HeldScreen {
  readonly name: string;
  readonly state: HeldStateMaker;
}

/**
 * An installed Stage, in as long a version as there may be.
 */
const INSTALLED = InstallState.cases.Installed.make({
  version: StageVersion.make('10.20.30'),
});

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
const installing = (install: InstallState): HeldStateMaker => {
  return Function.constant({
    ...PLAYED,
    install,
    run: StageRun.cases.Stopped.make({}),
  });
};

/**
 * An installed Stage in this state.
 */
const running = (run: StageRun, opening = PLAYED): HeldStateMaker => {
  return Function.constant({
    ...opening,
    install: INSTALLED,
    run,
  });
};

/**
 * An installation that ended in the failure.
 */
const failed = (failure: () => InstallFailure): HeldStateMaker => {
  return () => {
    return {
      ...PLAYED,
      install: InstallState.cases.Failed.make({
        failure: failure(),
      }),
      run: StageRun.cases.Stopped.make({}),
    };
  };
};

/**
 * What a failure of the disk or the network was caused by, which no screen shows.
 */
const causeOf = () => {
  return {
    cause: new Error('not shown'),
  };
};

/**
 * A Stage whose Show is near its end.
 */
const showing = (isFlashWarningGiven: boolean, isPlaying: boolean): HeldStateMaker => {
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
const beginning = (isOpeningPlayed: boolean): HeldStateMaker => {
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
const opening = (isPlaying: boolean, voice: HeldOpening['voice']): HeldStateMaker => {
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
const DOWNLOADING_A_THIRD = installing(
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
 * Every failure of an installation, with its longest texts.
 */
const FAILED_SCREENS: readonly HeldScreen[] = [
  {
    name: 'a damaged download',
    state: failed(() => {
      return ArchiveDamaged.make(causeOf());
    }),
  },
  {
    name: 'a full disk',
    state: failed(() => {
      return DiskFull.make({
        missing: 110_800_000_000,
      });
    }),
  },
  {
    name: 'a folder that cannot be used',
    state: failed(() => {
      return LibraryUnusable.make(causeOf());
    }),
  },
  {
    name: 'no Stage for this computer',
    state: failed(() => {
      return ReleaseMissing.make({});
    }),
  },
  {
    name: 'a list of downloads that is not trusted',
    state: failed(() => {
      return ReleasesUntrusted.make(causeOf());
    }),
  },
  {
    name: 'a build without a source',
    state: failed(() => {
      return SourceUnknown.make({});
    }),
  },
  {
    name: 'a source out of reach',
    state: failed(() => {
      return SourceUnreachable.make(causeOf());
    }),
  },
];

/**
 * Every screen about the Stage, with its longest texts.
 */
export const HELD_SCREENS: readonly HeldScreen[] = Array.appendAll(
  [
    {
      name: 'a Stage that is looked for',
      state: installing(InstallState.cases.Checking.make({})),
    },
    {
      name: 'a download',
      state: DOWNLOADING_A_THIRD,
    },
    {
      name: 'a download that is nearly there',
      state: DOWNLOADING,
    },
    {
      name: 'a Stage that is unpacked',
      state: installing(InstallState.cases.Unpacking.make({})),
    },
    {
      name: 'a ready Stage',
      state: READY,
    },
    {
      name: 'a Stage that starts',
      state: running(StageRun.cases.Starting.make({})),
    },
    {
      name: 'the warning of flashing light',
      state: WARNING,
    },
    {
      name: 'a Show to be started',
      state: BEGINNING,
    },
    {
      name: 'a Show without its Opening',
      state: beginning(false),
    },
    {
      name: 'a playing Opening',
      state: OPENING,
    },
    {
      name: 'an Opening whose voice gets ready',
      state: opening(true, 'preparing'),
    },
    {
      name: 'an Opening without its voice',
      state: opening(true, 'silent'),
    },
    {
      name: 'a paused Opening',
      state: opening(false, 'ready'),
    },
    {
      name: 'a playing Show',
      state: PLAYING,
    },
    {
      name: 'a paused Show',
      state: showing(true, false),
    },
    {
      name: 'a Stage that has closed',
      state: LOST,
    },
    {
      name: 'another Stage in its place',
      state: PORT_TAKEN,
    },
    {
      name: 'a Stage of another version',
      state: running(StageRun.cases.VersionMismatch.make({})),
    },
  ],
  FAILED_SCREENS,
);
