import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { InstallState, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Array, Function, Option, Struct } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { DOWNLOADING, failedOnDisk, failedWithoutSource, installing, LOST, noticeWhile, READY, running, showing, UNPACKING, UNTOUCHED } from '#tests/helpers/viewed-launcher.ts';

/**
 * A newer Stage that is ready to start.
 */
const NEWER_READY = UpdateState.cases.Ready.make({
  version: VersionNumber.make('1.5.0'),
});

describe('the screens the notice of the header stands on', () => {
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
  ])('are $what, whatever became of the reports', ({ snapshot }) => {
    const phases = Array.map(ReportsState.literals, (reports) => {
      return noticeWhile(NEWER_READY, {
        ...snapshot,
        reports,
      }).phase;
    });

    deepStrictEqual(Array.dedupe(phases), ['ready']);
  });

  it('are also the page about reports that the person opened', () => {
    const { phase } = noticeWhile(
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

    deepStrictEqual(phase, 'ready');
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
  ])('say the version of the Launcher alone while a first Stage is $what', ({ snapshot }) => {
    deepStrictEqual(noticeWhile(UpdateState.cases.Idle.make({}), snapshot()), {
      details: [],
      label: 'Launcher',
      news: '',
      phase: 'launcher',
      value: {
        kind: 'word',
        light: 'none',
        text: '0.1.0',
      },
      versions: ['Launcher 0.1.0'],
    });
  });

  it('say of a build that knows no place to download from that it does not update itself', () => {
    const notice = noticeWhile(UpdateState.cases.Off.make({}), {
      ...failedWithoutSource(),
      launcher: {
        ...READY.launcher,
        hasSource: false,
      },
    });

    deepStrictEqual(Struct.pick(notice, ['details', 'versions']), {
      details: ['This build does not update itself.'],
      versions: ['Launcher 0.1.0'],
    });
  });
});
