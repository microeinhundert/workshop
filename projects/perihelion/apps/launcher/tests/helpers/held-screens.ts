import { AppUpdateState, ArchiveDamaged, DiskFull, InstallState, LibraryUnusable, SourceUnknown, SourceUnreachable, UpdateState, VersionListUntrusted } from '@microeinhundert/updates';
import { Array } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { OLDER_LAUNCHER_SCREENS, UPDATING_LAUNCHER_SCREENS } from '#tests/helpers/held-launcher-screens.ts';
import {
  BEGINNING,
  beginning,
  DOWNLOADING,
  DOWNLOADING_A_THIRD,
  failed,
  type HeldScreen,
  INSTALLED,
  installing,
  LOST,
  LOST_UNPACKING,
  NEWER_STAGE,
  OPENING,
  opening,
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
 * What a failure of the disk or the network was caused by, which no screen shows.
 */
const causeOf = () => {
  return {
    cause: new Error('not shown'),
  };
};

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
 * Every failure of an installation that no newer Launcher helps with, with its longest texts.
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
      name: 'an Opening whose name is too long to say',
      state: opening(true, 'tooLong'),
    },
    {
      name: 'an Opening whose name the voice cannot say',
      state: opening(true, 'unsayable'),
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
  ],
  UPDATING_SCREENS,
  UPDATING_LAUNCHER_SCREENS,
  OLDER_LAUNCHER_SCREENS,
  FAILED_SCREENS,
]);
