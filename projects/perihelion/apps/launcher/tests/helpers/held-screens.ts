import { AppUpdateState, ArchiveDamaged, DiskFull, InstallState, LibraryUnusable, SourceUnknown, SourceUnreachable, UpdateState, VersionListUntrusted, VersionMissing } from '@microeinhundert/updates';
import { Array } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import {
  DOWNLOADING,
  DOWNLOADING_A_THIRD,
  failed,
  type HeldStateMaker,
  INSTALLED,
  installing,
  LOST,
  LOST_UNPACKING,
  LOST_WAITING,
  NEWER_LAUNCHER,
  NEWER_STAGE,
  PLAYING,
  PORT_TAKEN,
  READY,
  running,
  showing,
  updated,
  updating,
  updatingLauncher,
  WARNING,
} from '#tests/helpers/held-states.ts';

/**
 * A screen about the Stage: its name, and the state that shows it.
 */
interface HeldScreen {
  readonly name: string;
  readonly state: HeldStateMaker;
}

/**
 * What a failure of the disk or the network was caused by, which no screen shows.
 */
const causeOf = () => {
  return {
    cause: new Error('not shown'),
  };
};

/**
 * How far a newer Launcher can be, on the screens a person most often sees it on, and beside a newer Stage.
 */
const UPDATING_LAUNCHER_SCREENS: readonly HeldScreen[] = [
  {
    name: 'a download while a newer Launcher arrives',
    state: updatingLauncher(
      DOWNLOADING_A_THIRD,
      AppUpdateState.cases.Downloading.make({
        received: 51_400_000,
        size: 118_600_000,
        version: NEWER_LAUNCHER,
      }),
    ),
  },
  {
    name: 'a ready Stage while a newer Launcher is ready',
    state: updatingLauncher(
      READY,
      AppUpdateState.cases.Ready.make({
        version: NEWER_LAUNCHER,
      }),
    ),
  },
  {
    name: 'a playing Show while a newer Launcher is ready and a newer Stage arrives',
    state: updating(
      updatingLauncher(
        PLAYING,
        AppUpdateState.cases.Ready.make({
          version: NEWER_LAUNCHER,
        }),
      ),
      UpdateState.cases.Downloading.make({
        received: 47_100_000_000,
        size: 110_800_000_000,
        version: NEWER_STAGE,
      }),
    ),
  },
  {
    name: 'a ready Stage in a Launcher that cannot be replaced',
    state: updatingLauncher(
      READY,
      AppUpdateState.cases.NotPossible.make({
        fault: 'translocated',
      }),
    ),
  },
  {
    name: 'a closed Stage while a newer Launcher waits for room',
    state: LOST_WAITING,
  },
];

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
        version: NEWER_STAGE,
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
        version: NEWER_STAGE,
      }),
    ),
  },
  {
    name: 'a ready Stage while a newer one waits for room',
    state: updating(
      READY,
      UpdateState.cases.WaitingForRoom.make({
        missing: 110_800_000_000,
        version: NEWER_STAGE,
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
    state: updatingLauncher(
      failed(() => {
        return SourceUnknown.make({});
      }),
      AppUpdateState.cases.Off.make({}),
    ),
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
  UPDATING_LAUNCHER_SCREENS,
  FAILED_SCREENS,
]);
