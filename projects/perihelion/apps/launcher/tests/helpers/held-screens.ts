import { ArchiveDamaged, DiskFull, type InstallFailure, InstallState, LibraryUnusable, SourceUnknown, SourceUnreachable, UpdateState, VersionListUntrusted, VersionMissing, VersionNumber } from '@microeinhundert/updates';
import { Array, Function } from 'effect';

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
  version: VersionNumber.make('10.20.30'),
});

/**
 * A newer Stage, in as long a version as there may be.
 */
const NEWER = VersionNumber.make('10.21.30');

/**
 * No newer Stage that is known of.
 */
const IDLE = UpdateState.cases.Idle.make({});

/**
 * An installation while no Stage runs.
 */
const installing = (install: InstallState): HeldStateMaker => {
  return Function.constant({
    install,
    run: StageRun.cases.Stopped.make({}),
    update: IDLE,
  });
};

/**
 * An installed Stage in this state.
 */
const running = (run: StageRun): HeldStateMaker => {
  return Function.constant({
    install: INSTALLED,
    run,
    update: IDLE,
  });
};

/**
 * The same while an update of the Stage is that far.
 */
const updating = (state: HeldStateMaker, update: UpdateState): HeldStateMaker => {
  return () => {
    return {
      ...state(),
      update,
    };
  };
};

/**
 * The same once the newer Stage is there, which is the newest installed one from then on.
 */
const updated = (state: HeldStateMaker): HeldStateMaker => {
  return () => {
    return {
      ...state(),
      install: InstallState.cases.Installed.make({
        version: NEWER,
      }),
      update: UpdateState.cases.Ready.make({
        version: NEWER,
      }),
    };
  };
};

/**
 * An installation that ended in the failure.
 */
const failed = (failure: () => InstallFailure): HeldStateMaker => {
  return () => {
    return {
      install: InstallState.cases.Failed.make({
        failure: failure(),
      }),
      run: StageRun.cases.Stopped.make({}),
      update: IDLE,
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
 * A Stage whose Show plays.
 */
export const PLAYING = showing(true, true);

/**
 * A Stage that has closed while a newer one is unpacked.
 */
export const LOST_UNPACKING = updating(
  LOST,
  UpdateState.cases.Unpacking.make({
    version: NEWER,
  }),
);

/**
 * How far a newer Stage can be, on the screens a person most often sees it on.
 */
const UPDATING_SCREENS: readonly HeldScreen[] = [
  {
    name: 'a ready Stage while a newer one is looked for',
    state: updating(READY, UpdateState.cases.Checking.make({})),
  },
  {
    name: 'a playing Show while a newer Stage arrives',
    state: updating(
      PLAYING,
      UpdateState.cases.Downloading.make({
        received: 47_100_000_000,
        size: 110_800_000_000,
        version: NEWER,
      }),
    ),
  },
  {
    name: 'a closed Stage while a newer one is unpacked',
    state: LOST_UNPACKING,
  },
  {
    name: 'a warning while a newer Stage is ready',
    state: updated(WARNING),
  },
  {
    name: 'a warning after a newer Stage was set aside',
    state: updating(
      WARNING,
      UpdateState.cases.SetAside.make({
        inUse: INSTALLED.version,
        version: NEWER,
      }),
    ),
  },
  {
    name: 'a ready Stage while a newer one waits for room',
    state: updating(
      READY,
      UpdateState.cases.WaitingForRoom.make({
        missing: 110_800_000_000,
        version: NEWER,
      }),
    ),
  },
];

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
      return VersionMissing.make({});
    }),
  },
  {
    name: 'a list of downloads that is not trusted',
    state: failed(() => {
      return VersionListUntrusted.make(causeOf());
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
export const HELD_SCREENS: readonly HeldScreen[] = Array.flatten([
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
  UPDATING_SCREENS,
  FAILED_SCREENS,
]);
