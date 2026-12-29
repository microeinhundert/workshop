import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { type AppUpdateState, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Option } from 'effect';

import type { LauncherNotice } from '#src/pages/launcher-page/launcher-notice.ts';
import { LAUNCHER_ARRIVING, LAUNCHER_READY, RESTART, STAGE_READY } from '#tests/helpers/launcher-notices.ts';
import { LAUNCHER_MOVABLE, LAUNCHER_MOVING, launcherStuck } from '#tests/helpers/stuck-launchers.ts';
import { noticeOf, READY } from '#tests/helpers/viewed-launcher.ts';

/**
 * A newer Stage that is downloaded.
 */
const STAGE_ARRIVING = UpdateState.cases.Downloading.make({
  received: 1_100_000_000,
  size: 2_600_000_000,
  version: VersionNumber.make('1.5.0'),
});

/**
 * What the notice says at a glance.
 */
const glanceOf = ({ label, value }: LauncherNotice) => {
  return `${label} ${value.text}`;
};

describe('the notice of the header, for a newer Launcher and a newer Stage', () => {
  it('tells of each in a part of its own, the Launcher first as in the versions', () => {
    const { news, parts } = noticeOf({
      ...READY,
      launcherUpdate: LAUNCHER_READY,
      update: STAGE_ARRIVING,
    });

    deepStrictEqual(parts, [
      {
        action: Option.some(RESTART),
        details: ['Launcher 0.2.0 is ready.', 'It opens the next time you start the Launcher.'],
        key: 'launcher-restartable',
      },
      {
        action: Option.none(),
        details: ['Stage 1.5.0 is on its way.', '1.1 GB of 2.6 GB'],
        key: 'stage-downloading',
      },
    ]);
    deepStrictEqual(news, ['A new Launcher is ready.', 'A new Stage is on its way.']);
  });

  it.each<{
    readonly glance: string;
    readonly launcherUpdate: AppUpdateState;
    readonly update: UpdateState;
    readonly what: string;
  }>([
    {
      glance: 'New Stage 42%',
      launcherUpdate: LAUNCHER_ARRIVING,
      update: STAGE_ARRIVING,
      what: 'the Stage while both arrive',
    },
    {
      glance: 'New Launcher ready',
      launcherUpdate: LAUNCHER_READY,
      update: STAGE_ARRIVING,
      what: 'the Launcher once there is something to press',
    },
    {
      glance: 'New Launcher ready',
      launcherUpdate: LAUNCHER_READY,
      update: STAGE_READY,
      what: 'the Launcher where both are ready',
    },
    {
      glance: 'New Launcher 50%',
      launcherUpdate: LAUNCHER_ARRIVING,
      update: STAGE_READY,
      what: 'what still arrives where the other is ready',
    },
    {
      glance: 'New Stage needs 1.3 GB more',
      launcherUpdate: LAUNCHER_READY,
      update: UpdateState.cases.WaitingForRoom.make({
        missing: 1_300_000_000,
        version: VersionNumber.make('1.5.0'),
      }),
      what: 'what waits for the person first',
    },
    {
      glance: 'New Stage ready',
      launcherUpdate: launcherStuck('translocated'),
      update: STAGE_READY,
      what: 'what is new before what cannot be',
    },
    {
      glance: 'New Stage 42%',
      launcherUpdate: LAUNCHER_MOVABLE,
      update: STAGE_ARRIVING,
      what: 'the Stage while it arrives, though the Launcher could be moved',
    },
    {
      glance: 'New Stage unpacking',
      launcherUpdate: LAUNCHER_MOVABLE,
      update: UpdateState.cases.Unpacking.make({
        version: VersionNumber.make('1.5.0'),
      }),
      what: 'the Stage while it is unpacked, though the Launcher could be moved',
    },
    {
      glance: 'Launcher can’t update',
      launcherUpdate: LAUNCHER_MOVABLE,
      update: STAGE_READY,
      what: 'the Launcher where the person can have it moved',
    },
    {
      glance: 'Launcher moving',
      launcherUpdate: LAUNCHER_MOVING,
      update: STAGE_ARRIVING,
      what: 'the Launcher while it moves',
    },
  ])('says at a glance $what', ({ glance, launcherUpdate, update }) => {
    const notice = noticeOf({
      ...READY,
      launcherUpdate,
      update,
    });

    deepStrictEqual(glanceOf(notice), glance);
  });
});
