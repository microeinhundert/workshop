import { describe, it } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { InstallState, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Array, Function, Option, Struct } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { ReportsState } from '#src/features/reports/model/reports-state.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { launcherView } from '#src/pages/launcher-page/launcher-view.ts';
import type { StageNotice } from '#src/pages/launcher-page/stage-notice.ts';
import { DOWNLOADING, failedOnDisk, installing, LOST, type PageState, READY, running, showing, UNPACKING, UNTOUCHED } from '#tests/helpers/viewed-launcher.ts';

/**
 * The newer Version of these tests.
 */
const NEWER = VersionNumber.make('1.5.0');

/**
 * A newer Stage that is ready to start.
 */
const NEWER_READY = UpdateState.cases.Ready.make({
  version: NEWER,
});

/**
 * What the header says of the installed Stage while an update of it is that far.
 */
const noticeWhile = (update: UpdateState, snapshot: LauncherSnapshot = READY, state: PageState = UNTOUCHED): Option.Option<StageNotice> => {
  return launcherView(
    {
      ...snapshot,
      update,
    },
    state,
  ).header.notice;
};

describe('the notice of the installed Stage', () => {
  it.each<{
    readonly notice: StageNotice;
    readonly update: UpdateState;
  }>([
    {
      notice: {
        details: ['Version 1.4.0 is installed.', 'A newer one arrives by itself.'],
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
        details: ['Version 1.4.0 is installed.', 'This build of the Launcher does not update it.'],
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
        details: ['Version 1.4.0 is installed.', 'The Launcher is looking for a newer one.'],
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
      update: NEWER_READY,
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
  ])('says how far a newer one is: $update._tag', ({ notice, update }) => {
    assertSome(noticeWhile(update), notice);
  });

  it.each([
    {
      snapshot: READY,
      what: 'a ready Stage',
    },
    {
      snapshot: running(StageRun.cases.Starting.make({})),
      what: 'a Stage that starts',
    },
    {
      snapshot: showing(false),
      what: 'the warning of flashing light',
    },
    {
      snapshot: showing(true),
      what: 'a playing Show',
    },
    {
      snapshot: LOST,
      what: 'a Stage that has closed',
    },
    {
      snapshot: running(StageRun.cases.PortTaken.make({})),
      what: 'another Stage in its place',
    },
    {
      snapshot: running(StageRun.cases.VersionMismatch.make({})),
      what: 'a Stage of another version',
    },
  ])('stands on $what, whatever became of the reports', ({ snapshot }) => {
    const phases = Array.map(ReportsState.literals, (reports) => {
      return Option.map(
        noticeWhile(NEWER_READY, {
          ...snapshot,
          reports,
        }),
        Struct.get('phase'),
      );
    });

    deepStrictEqual(Array.dedupe(phases), [Option.some('ready')]);
  });

  it('stands on the page about reports that the person opened', () => {
    const notice = noticeWhile(
      NEWER_READY,
      {
        ...READY,
        reports: 'agreed',
      },
      {
        ...UNTOUCHED,
        reports: {
          ...UNTOUCHED.reports,
          openedOn: Option.some({
            reports: 'agreed',
            stageKey: 'ready',
          }),
        },
      },
    );

    assertSome(Option.map(notice, Struct.get('phase')), 'ready');
  });

  it.each([
    {
      snapshot: Function.constant(installing(InstallState.cases.Checking.make({}))),
      what: 'looked for',
    },
    {
      snapshot: Function.constant(DOWNLOADING),
      what: 'downloaded',
    },
    {
      snapshot: Function.constant(UNPACKING),
      what: 'unpacked',
    },
    {
      snapshot: failedOnDisk,
      what: 'missing after a failure',
    },
  ])('leaves a first Stage that is $what to its own screen', ({ snapshot }) => {
    assertNone(noticeWhile(UpdateState.cases.Idle.make({}), snapshot()));
  });
});
