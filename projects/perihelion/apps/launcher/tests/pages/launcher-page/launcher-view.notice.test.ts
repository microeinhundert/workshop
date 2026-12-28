import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { UpdateState, VersionNumber } from '@microeinhundert/updates';

import type { LauncherNotice } from '#src/pages/launcher-page/launcher-notice.ts';
import { noticeWhile } from '#tests/helpers/viewed-launcher.ts';

/**
 * The newer Version of these tests.
 */
const NEWER = VersionNumber.make('1.5.0');

describe('the notice of the header', () => {
  it.each<{
    readonly notice: Omit<LauncherNotice, 'versions'>;
    readonly update: UpdateState;
  }>([
    {
      notice: {
        details: ['A newer Stage arrives by itself.'],
        label: 'Stage',
        news: '',
        phase: 'installed',
        value: {
          kind: 'word',
          light: 'none',
          text: '1.4.0',
        },
      },
      update: UpdateState.cases.Idle.make({}),
    },
    {
      notice: {
        details: ['This build updates neither the Stage nor itself.'],
        label: 'Stage',
        news: '',
        phase: 'installed',
        value: {
          kind: 'word',
          light: 'none',
          text: '1.4.0',
        },
      },
      update: UpdateState.cases.Off.make({}),
    },
    {
      notice: {
        details: ['The Launcher is looking for a newer Stage.'],
        label: 'Stage',
        news: '',
        phase: 'installed',
        value: {
          kind: 'word',
          light: 'passing',
          text: '1.4.0',
        },
      },
      update: UpdateState.cases.Checking.make({}),
    },
    {
      notice: {
        details: ['Version 1.5.0 is on its way.', '1.3 GB of 2.6 GB'],
        label: 'New Stage',
        news: 'A new Stage is on its way.',
        phase: 'downloading',
        value: {
          kind: 'figure',
          part: 0.5,
          text: '50%',
        },
      },
      update: UpdateState.cases.Downloading.make({
        received: 1_300_000_000,
        size: 2_600_000_000,
        version: NEWER,
      }),
    },
    {
      notice: {
        details: ['Version 1.5.0 has arrived.', 'The Launcher is unpacking it.'],
        label: 'New Stage',
        news: '',
        phase: 'unpacking',
        value: {
          kind: 'word',
          light: 'passing',
          text: 'unpacking',
        },
      },
      update: UpdateState.cases.Unpacking.make({
        version: NEWER,
      }),
    },
    {
      notice: {
        details: ['Version 1.5.0 is ready.', 'It opens the next time you start the Stage.'],
        label: 'New Stage',
        news: 'A new Stage is ready.',
        phase: 'ready',
        value: {
          kind: 'word',
          light: 'full',
          text: 'ready',
        },
      },
      update: UpdateState.cases.Ready.make({
        version: NEWER,
      }),
    },
    {
      notice: {
        details: ['Version 1.5.0 didn’t start, so it was set aside.', 'Version 1.4.0 is in use until a newer one arrives.'],
        label: 'New Stage',
        news: 'The new Stage didn’t start and was set aside. Version 1.4.0 is in use.',
        phase: 'set-aside',
        value: {
          kind: 'word',
          light: 'none',
          text: 'set aside',
        },
      },
      update: UpdateState.cases.SetAside.make({
        inUse: VersionNumber.make('1.4.0'),
        version: NEWER,
      }),
    },
    {
      notice: {
        details: ['Version 1.5.0 is waiting for room on this disk.', 'Free 1.3 GB more, and it arrives by itself.'],
        label: 'New Stage needs',
        news: 'A new Stage is waiting for room on this disk.',
        phase: 'waiting',
        value: {
          kind: 'word',
          light: 'none',
          text: '1.3 GB more',
        },
      },
      update: UpdateState.cases.WaitingForRoom.make({
        missing: 1_200_000_001,
        version: NEWER,
      }),
    },
  ])('says how far a newer Stage is, beside both versions: $update._tag', ({ notice, update }) => {
    deepStrictEqual(noticeWhile(update), {
      ...notice,
      versions: ['Launcher 0.1.0', 'Stage 1.4.0'],
    });
  });
});
