import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Option } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { STAGE_READY } from '#tests/helpers/launcher-notices.ts';
import { LOST, noticeWhile, READY, running, showing, UNTOUCHED } from '#tests/helpers/viewed-launcher.ts';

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
      return noticeWhile(STAGE_READY, {
        ...snapshot,
        reports,
      }).phase;
    });

    deepStrictEqual(Array.dedupe(phases), ['stage-ready']);
  });

  it('are also the page about reports that the person opened', () => {
    const { phase } = noticeWhile(
      STAGE_READY,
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

    deepStrictEqual(phase, 'stage-ready');
  });
});
