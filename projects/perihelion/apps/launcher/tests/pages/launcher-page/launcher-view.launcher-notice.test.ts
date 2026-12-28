import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { AppUpdateState } from '@microeinhundert/updates';
import { Array, Option, Struct } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import type { LauncherNotice } from '#src/pages/launcher-page/launcher-notice.ts';
import type { ScreenAction } from '#src/pages/launcher-page/screen-parts.ts';
import { LAUNCHER_ARRIVING, LAUNCHER_CHECKING, LAUNCHER_READY, LAUNCHER_SET_ASIDE, LAUNCHER_UNMOVED, RESTART } from '#tests/helpers/launcher-notices.ts';
import { NEWER_LAUNCHER } from '#tests/helpers/launcher-updates.ts';
import { DOWNLOADING, noticeOfLauncher, running, showing } from '#tests/helpers/viewed-launcher.ts';

/**
 * What the notice says of a newer Launcher while nothing is said of a newer Stage.
 */
interface OwnNotice extends Pick<LauncherNotice, 'label' | 'phase' | 'value'> {
  readonly action?: ScreenAction;
  readonly details: readonly string[];
  readonly news: string;
}

describe('the notice of the header, for a newer Launcher', () => {
  it.each<{
    readonly launcherUpdate: AppUpdateState;
    readonly notice: OwnNotice;
  }>([
    {
      launcherUpdate: LAUNCHER_CHECKING,
      notice: {
        details: ['The Launcher is looking for newer versions.'],
        label: 'Stage',
        news: '',
        phase: 'installed',
        value: {
          kind: 'word',
          light: 'passing',
          text: '1.4.0',
        },
      },
    },
    {
      launcherUpdate: LAUNCHER_ARRIVING,
      notice: {
        details: ['Launcher 0.2.0 is on its way.', '60.0 MB of 120.0 MB'],
        label: 'New Launcher',
        news: 'A new Launcher is on its way.',
        phase: 'launcher-downloading',
        value: {
          kind: 'figure',
          part: 0.5,
          text: '50%',
        },
      },
    },
    {
      launcherUpdate: AppUpdateState.cases.Unpacking.make({
        version: NEWER_LAUNCHER,
      }),
      notice: {
        details: ['Launcher 0.2.0 has arrived.', 'The Launcher is unpacking it.'],
        label: 'New Launcher',
        news: '',
        phase: 'launcher-unpacking',
        value: {
          kind: 'word',
          light: 'passing',
          text: 'unpacking',
        },
      },
    },
    {
      launcherUpdate: LAUNCHER_READY,
      notice: {
        action: RESTART,
        details: ['Launcher 0.2.0 is ready.', 'It opens the next time you start the Launcher.'],
        label: 'New Launcher',
        news: 'A new Launcher is ready.',
        phase: 'launcher-restartable',
        value: {
          kind: 'word',
          light: 'full',
          text: 'ready',
        },
      },
    },
    {
      launcherUpdate: LAUNCHER_SET_ASIDE,
      notice: {
        details: ['Launcher 0.2.0 didn’t work, so it was set aside.', 'Launcher 0.1.0 is in use until a newer one arrives.'],
        label: 'New Launcher',
        news: 'The new Launcher didn’t work and was set aside. Launcher 0.1.0 is in use.',
        phase: 'launcher-set-aside',
        value: {
          kind: 'word',
          light: 'none',
          text: 'set aside',
        },
      },
    },
    {
      launcherUpdate: AppUpdateState.cases.WaitingForRoom.make({
        missing: 200_000_000,
        version: NEWER_LAUNCHER,
      }),
      notice: {
        details: ['Launcher 0.2.0 is waiting for room on this disk.', 'Free 200.0 MB more, and it arrives by itself.'],
        label: 'New Launcher needs',
        news: 'A new Launcher is waiting for room on this disk.',
        phase: 'launcher-waiting',
        value: {
          kind: 'word',
          light: 'none',
          text: '200.0 MB more',
        },
      },
    },
  ])('says how far it is, beside both versions: $launcherUpdate._tag', ({ launcherUpdate, notice: { action, details, news, ...said } }) => {
    deepStrictEqual(noticeOfLauncher(launcherUpdate), {
      ...said,
      news: [news, ''],
      parts: [
        {
          action: Option.fromUndefinedOr(action),
          details,
          key: said.phase,
        },
      ],
      versions: ['Launcher 0.1.0', 'Stage 1.4.0'],
    });
  });

  it('says of a newer one that could not be put in place that it was that, and not that it did not work', () => {
    const { news, parts } = noticeOfLauncher(LAUNCHER_UNMOVED);

    deepStrictEqual(news, ['The new Launcher couldn’t be put in place and was set aside. Launcher 0.1.0 is in use.', '']);
    deepStrictEqual(Array.flatMap(parts, Struct.get('details')), ['Launcher 0.2.0 couldn’t be put in place, so it was set aside.', 'Launcher 0.1.0 is in use until a newer one arrives.']);
  });

  it.each([
    {
      snapshot: running(StageRun.cases.Starting.make({})),
      what: 'starts',
    },
    {
      snapshot: showing(true),
      what: 'runs',
    },
  ])('says that the restart closes a Stage that $what', ({ snapshot }) => {
    const { parts } = noticeOfLauncher(LAUNCHER_READY, snapshot);

    deepStrictEqual(parts, [
      {
        action: Option.some(RESTART),
        details: ['Launcher 0.2.0 is ready.', 'Restarting closes the Stage.'],
        key: 'launcher-restartable',
      },
    ]);
  });

  it('stands on the screens of a first Stage too, beside the version of the Launcher alone', () => {
    const { parts, versions, ...notice } = noticeOfLauncher(LAUNCHER_ARRIVING, DOWNLOADING);

    deepStrictEqual(notice.phase, 'launcher-downloading');
    deepStrictEqual(Array.flatMap(parts, Struct.get('details')), ['Launcher 0.2.0 is on its way.', '60.0 MB of 120.0 MB']);
    deepStrictEqual(versions, ['Launcher 0.1.0']);
  });
});
