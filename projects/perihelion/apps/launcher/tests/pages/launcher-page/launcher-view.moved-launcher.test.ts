import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { type AppUpdateState, UpdateState } from '@microeinhundert/updates';
import { Array, Option, Struct } from 'effect';

import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { LAUNCHER_ARRIVING, LAUNCHER_CHECKING, LAUNCHER_OFF, LAUNCHER_READY, STAGE_READY } from '#tests/helpers/launcher-notices.ts';
import { noticeOf, READY } from '#tests/helpers/viewed-launcher.ts';

/**
 * A Launcher that its move has opened, and whose Stage waits to be started.
 */
const MOVED: LauncherSnapshot = {
  ...READY,
  hasMoved: true,
};

describe('the notice of the header, for a Launcher that has moved', () => {
  it('says where it is, and that the one it was opened from can go', () => {
    deepStrictEqual(noticeOf(MOVED), {
      label: 'Launcher',
      news: ['The Launcher has moved to Applications.', ''],
      parts: [
        {
          action: Option.none(),
          details: ['Perihelion is in Applications now.', 'You can delete the one you opened before.'],
          key: 'launcher-moved',
        },
      ],
      phase: 'launcher-moved',
      value: {
        kind: 'word',
        light: 'full',
        text: 'moved',
      },
      versions: ['Launcher 0.1.0', 'Stage 1.4.0'],
    });
  });

  it.each<{
    readonly glance: string;
    readonly launcherUpdate: AppUpdateState;
    readonly parts: readonly string[];
    readonly update?: UpdateState;
    readonly what: string;
  }>([
    {
      glance: 'Launcher moved',
      launcherUpdate: LAUNCHER_CHECKING,
      parts: ['launcher-moved'],
      what: 'while it looks for a newer one',
    },
    {
      glance: 'Launcher moved',
      launcherUpdate: LAUNCHER_OFF,
      parts: ['launcher-moved'],
      what: 'where none ever comes',
    },
    {
      glance: 'New Launcher 50%',
      launcherUpdate: LAUNCHER_ARRIVING,
      parts: ['launcher-moved', 'launcher-downloading'],
      what: 'beside a newer one that arrives, which is said at a glance',
    },
    {
      glance: 'Launcher moved',
      launcherUpdate: LAUNCHER_CHECKING,
      parts: ['launcher-moved', 'stage-ready'],
      update: STAGE_READY,
      what: 'beside a newer Stage that is ready',
    },
    {
      glance: 'New Launcher ready',
      launcherUpdate: LAUNCHER_READY,
      parts: ['launcher-moved', 'launcher-restartable'],
      what: 'beside a newer one that is ready',
    },
    {
      glance: 'New Launcher ready',
      launcherUpdate: LAUNCHER_READY,
      parts: ['launcher-restartable', 'stage-ready'],
      update: STAGE_READY,
      what: 'but where a button and a newer Stage leave it no room',
    },
  ])('says so $what', ({ glance, launcherUpdate, parts, update = UpdateState.cases.Idle.make({}) }) => {
    const { label, value, ...said } = noticeOf({
      ...MOVED,
      launcherUpdate,
      update,
    });

    deepStrictEqual(`${label} ${value.text}`, glance);
    deepStrictEqual(Array.map(said.parts, Struct.get('key')), parts);
  });

  it('tells a screen reader of a newer one that arrives, once there is one', () => {
    const { news } = noticeOf({
      ...MOVED,
      launcherUpdate: LAUNCHER_ARRIVING,
    });

    deepStrictEqual(news, ['A new Launcher is on its way.', '']);
  });
});
