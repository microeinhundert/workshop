import { Array, Function, Number, Option, pipe, Result, Schema } from 'effect';

import { AutomationTestsFailed } from '#src/features/automation-tests/model/automation-failures.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The states of a test that passed: without warnings or with them (`EAutomationState` of the engine).
 */
const PASSED_STATES = ['Success', 'SuccessWithWarnings'];

/**
 * One test of a report: its full name (`Perihelion.StageSpace.Position.…`)
 * and how it ended (`Success`, `Fail`, `NotRun`, `InProcess`).
 */
const AutomationTest = Schema.Struct({
  fullTestPath: Schema.String,
  state: Schema.String,
});

/**
 * The report the engine's Automation tests write as `index.json` into the folder
 * of `-ReportExportPath` (`FAutomatedTestPassResults`): how many tests passed,
 * with warnings or without, failed, did not run or did not end, and each test.
 */
export const AutomationReport = Schema.Struct({
  failed: Schema.Int,
  inProcess: Schema.Int,
  notRun: Schema.Int,
  succeeded: Schema.Int,
  succeededWithWarnings: Schema.Int,
  tests: Schema.Array(AutomationTest),
});

/**
 * A report of the Automation tests.
 */
export type AutomationReport = typeof AutomationReport.Type;

/**
 * How many tests ended in a state.
 */
const countIn = (tests: AutomationReport['tests'], state: string) => {
  return Array.countBy(tests, (test) => {
    return test.state === state;
  });
};

/**
 * The reports of the parts of one run as the report of the whole: each test once,
 * though two parts ran it, as where there are more parts than there is to share out.
 */
export const mergedReport = (reports: readonly AutomationReport[]): AutomationReport => {
  const tests = pipe(
    reports,
    Array.flatMap((report) => {
      return report.tests;
    }),
    Array.dedupeWith((one, other) => {
      return one.fullTestPath === other.fullTestPath && one.state === other.state;
    }),
  );

  return {
    failed: countIn(tests, 'Fail'),
    inProcess: countIn(tests, 'InProcess'),
    notRun: countIn(tests, 'NotRun'),
    succeeded: countIn(tests, 'Success'),
    succeededWithWarnings: countIn(tests, 'SuccessWithWarnings'),
    tests,
  };
};

/**
 * The tests of a report that did not pass, each with how it ended.
 */
const unpassedTests = (report: AutomationReport) => {
  return Array.filterMap(report.tests, (test) => {
    if (Array.contains(PASSED_STATES, test.state)) {
      return Result.failVoid;
    }

    return Result.succeed(`${test.fullTestPath} (${test.state})`);
  });
};

/**
 * The tests a run looked for, in words: every test named `Perihelion.*`, or those under the name prefix it was given.
 */
const testsLookedFor = (prefix: Option.Option<string>) => {
  return Option.match(prefix, {
    onNone: Function.constant('named Perihelion.*'),
    onSome: (start) => {
      return `whose name starts with ${start}`;
    },
  });
};

/**
 * How many tests passed: fails with `AutomationTestsFailed`, naming each test that did
 * not pass, where one failed, did not run or did not end, and where none ran, as a
 * test filter that matches no test leaves a run, naming the prefix the run was given.
 */
export const requireTestsPassed = (report: AutomationReport, prefix: Option.Option<string>): Result.Result<number, AutomationTestsFailed> => {
  const passed = report.succeeded + report.succeededWithWarnings;
  const unpassed = Number.sumAll([report.failed, report.notRun, report.inProcess]);

  if (unpassed > 0) {
    return Result.fail(
      AutomationTestsFailed.make({
        message: `${unpassed} of ${counted(passed + unpassed, 'Automation test')} did not pass: ${Array.join(unpassedTests(report), ', ')}.`,
      }),
    );
  }

  if (passed === 0) {
    return Result.fail(
      AutomationTestsFailed.make({
        message: `No Automation test ran: the engine found no test ${testsLookedFor(prefix)}.`,
      }),
    );
  }

  return Result.succeed(passed);
};
