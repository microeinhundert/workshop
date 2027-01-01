import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';

import { AutomationTestsFailed } from '#src/features/automation-tests/model/automation-failures.ts';
import { type AutomationReport, requireTestsPassed } from '#src/features/automation-tests/model/automation-report.ts';

/**
 * The report of a run in which every test passed, one of them with warnings.
 */
const PASSED: AutomationReport = {
  failed: 0,
  inProcess: 0,
  notRun: 0,
  succeeded: 1,
  succeededWithWarnings: 1,
  tests: [
    {
      entries: [],
      fullTestPath: 'Perihelion.StageSpace.Position.keeps the audience’s right at +Y',
      state: 'Success',
    },
    {
      entries: [],
      fullTestPath: 'Perihelion.StageSpace.Direction.keeps a direction’s length',
      state: 'Success',
    },
  ],
};

describe('Automation report', () => {
  it('requireTestsPassed counts the tests that passed, with warnings or without', () => {
    assertSuccess(requireTestsPassed(PASSED, []), 2);
  });

  it('requireTestsPassed counts a run of one test in the singular', () => {
    const report: AutomationReport = {
      ...PASSED,
      failed: 1,
      succeeded: 0,
      succeededWithWarnings: 0,
      tests: [
        {
          entries: [],
          fullTestPath: 'Perihelion.StageSpace.Position.keeps the audience’s right at +Y',
          state: 'Fail',
        },
      ],
    };

    assertFailure(
      requireTestsPassed(report, []),
      AutomationTestsFailed.make({
        message: '1 of 1 Automation test did not pass:\n- Perihelion.StageSpace.Position.keeps the audience’s right at +Y (Fail)',
      }),
    );
  });

  it('requireTestsPassed fails naming each test that failed, with the count that passed', () => {
    const report: AutomationReport = {
      ...PASSED,
      failed: 1,
      succeededWithWarnings: 0,
      tests: [
        {
          entries: [],
          fullTestPath: 'Perihelion.StageSpace.Position.keeps the audience’s right at +Y',
          state: 'Success',
        },
        {
          entries: [],
          fullTestPath: 'Perihelion.StageSpace.Position.places the stage upstage of the audience, along +X',
          state: 'Fail',
        },
      ],
    };

    assertFailure(
      requireTestsPassed(report, []),
      AutomationTestsFailed.make({
        message: '1 of 2 Automation tests did not pass:\n- Perihelion.StageSpace.Position.places the stage upstage of the audience, along +X (Fail)',
      }),
    );
  });

  it('requireTestsPassed fails on tests that did not run or did not finish', () => {
    const report: AutomationReport = {
      ...PASSED,
      inProcess: 1,
      notRun: 1,
      succeeded: 0,
      succeededWithWarnings: 0,
      tests: [
        {
          entries: [],
          fullTestPath: 'Perihelion.StageSpace.Direction.keeps a direction’s length',
          state: 'NotRun',
        },
        {
          entries: [],
          fullTestPath: 'Perihelion.StageSpace.Position.keeps the audience’s right at +Y',
          state: 'InProcess',
        },
      ],
    };

    assertFailure(
      requireTestsPassed(report, []),
      AutomationTestsFailed.make({
        message: '2 of 2 Automation tests did not pass:\n- Perihelion.StageSpace.Direction.keeps a direction’s length (NotRun)\n- Perihelion.StageSpace.Position.keeps the audience’s right at +Y (InProcess)',
      }),
    );
  });

  it('requireTestsPassed names beside the tests that failed the prefixes that match none', () => {
    const report: AutomationReport = {
      ...PASSED,
      failed: 1,
      succeeded: 0,
      succeededWithWarnings: 0,
      tests: [
        {
          entries: [],
          fullTestPath: 'Perihelion.StageSpace.Position.keeps the audience’s right at +Y',
          state: 'Fail',
        },
      ],
    };

    assertFailure(
      requireTestsPassed(report, ['Perihelion.Nothing', 'Perihelion.StageSpace', 'Perihelion.Nowhere']),
      AutomationTestsFailed.make({
        message: '1 of 1 Automation test did not pass:\n- Perihelion.StageSpace.Position.keeps the audience’s right at +Y (Fail)\nBeside that, the engine found no test whose name starts with Perihelion.Nothing or Perihelion.Nowhere.',
      }),
    );
  });

  it('requireTestsPassed fails where no test ran, as a filter that matches no test leaves it', () => {
    const report: AutomationReport = {
      failed: 0,
      inProcess: 0,
      notRun: 0,
      succeeded: 0,
      succeededWithWarnings: 0,
      tests: [],
    };

    assertFailure(
      requireTestsPassed(report, []),
      AutomationTestsFailed.make({
        message: 'No Automation test ran: the engine found no test named Perihelion.*.',
      }),
    );
  });
});
