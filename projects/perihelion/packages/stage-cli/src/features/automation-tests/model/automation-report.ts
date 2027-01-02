import { Array, Number, Option, pipe, Predicate, Record, Result, Schema, String, Struct, Tuple } from 'effect';

import { AutomationTestsFailed } from '#src/features/automation-tests/model/automation-failures.ts';
import type { TestPart } from '#src/features/automation-tests/model/test-parts.ts';
import { unmatchedPrefixes } from '#src/features/automation-tests/model/test-prefix.ts';
import type { TestSeconds } from '#src/features/automation-tests/model/test-seconds.ts';
import { counted } from '#src/shared/model/counted.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * The states of a test that passed: without warnings or with them (`EAutomationState` of the engine).
 */
const PASSED_STATES = ['Success', 'SuccessWithWarnings'];

/**
 * What a test wrote as it ran (`FAutomationExecutionEntry`): an error, a warning or a note,
 * with the file and the line it comes from, which are empty and -1 where the engine has none.
 */
const TestEntry = Schema.Struct({
  event: Schema.Struct({
    message: Schema.String,
    type: Schema.String,
  }),
  filename: Schema.String,
  lineNumber: Schema.Int,
});

/**
 * One test of a report: how long it took, seconds, what it wrote, its full name
 * (`Perihelion.StageSpace.Position.…`) and how it ended (`Success`, `Fail`, `NotRun`, `InProcess`).
 */
const AutomationTest = Schema.Struct({
  duration: Schema.optionalKey(Schema.Finite),
  entries: Schema.Array(TestEntry),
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
 * The report of one part of a shared-out run.
 */
export interface PartReport {
  readonly report: AutomationReport;
  readonly testPart: TestPart;
}

/**
 * What is wrong with the parts of a run that ran no test where another ran some,
 * each named, none where there is no such part: a part that is given none says so
 * and leaves no report, so the engine left out those this one was given.
 */
export const idleParts = (parts: readonly PartReport[]): Option.Option<AutomationTestsFailed> => {
  const [busy, idle] = Array.partition(parts, ({ report, testPart }) => {
    if (Array.isReadonlyArrayNonEmpty(report.tests)) {
      return Result.succeed(testPart);
    }

    return Result.fail(`part ${testPart.part + 1} of ${testPart.parts}`);
  });

  if (!Array.isReadonlyArrayNonEmpty(idle) || Array.isReadonlyArrayEmpty(busy)) {
    return Option.none();
  }

  return Option.some(
    AutomationTestsFailed.make({
      message: `No Automation test ran in ${spokenList(idle)}, though the stage gave it some: the engine found none of those it was given there. Run them again with --parts 1.`,
    }),
  );
};

/**
 * An error of a test in words, indented below the test's name, with its file and line where the engine has them.
 */
const errorInWords = ({ event, filename, lineNumber }: typeof TestEntry.Type) => {
  const place = String.isEmpty(filename) ? '' : ` [${filename}(${lineNumber})]`;

  return `\n  ${String.replaceAll(String.trimEnd(event.message), /\r?\n/gu, '\n  ')}${place}`;
};

/**
 * The errors of a test, in words.
 */
const errorsInWords = (entries: AutomationReport['tests'][number]['entries']) => {
  const errors = Array.filter(entries, ({ event }) => {
    return event.type === 'Error';
  });

  return Array.join(Array.map(errors, errorInWords), '');
};

/**
 * The tests of a report that did not pass, each with how it ended and its errors below it.
 */
const unpassedTests = (report: AutomationReport) => {
  return Array.filterMap(report.tests, (test) => {
    if (Array.contains(PASSED_STATES, test.state)) {
      return Result.failVoid;
    }

    return Result.succeed(`\n- ${test.fullTestPath} (${test.state})${errorsInWords(test.entries)}`);
  });
};

/**
 * Whether a report holds a test of a name, however it ended.
 */
export const holdsTest = (report: AutomationReport, name: string) => {
  return Array.some(report.tests, ({ fullTestPath }) => {
    return fullTestPath === name;
  });
};

/**
 * The seconds of the tests of a report that passed, by their names: one that failed may have stopped early.
 */
export const secondsOf = (report: AutomationReport): TestSeconds => {
  return Record.fromEntries(
    Array.filterMap(report.tests, ({ duration, fullTestPath, state }) => {
      if (Predicate.isUndefined(duration) || !Array.contains(PASSED_STATES, state)) {
        return Result.failVoid;
      }

      return Result.succeed(Tuple.make(fullTestPath, duration));
    }),
  );
};

/**
 * That the engine found no test a run looked for, in words: under the name prefixes
 * that none starts with, or none named `Perihelion.*` at all where the run was given no prefix.
 */
const noneFound = (unmatched: readonly string[]) => {
  if (Array.isReadonlyArrayNonEmpty(unmatched)) {
    return `the engine found no test whose name starts with ${spokenList(unmatched, 'or')}.`;
  }

  return 'the engine found no test named Perihelion.*.';
};

/**
 * The name prefixes that match no test, in words below the tests that did not pass: nothing where each matches one.
 */
const besideFailures = (unmatched: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(unmatched)) {
    return '';
  }

  return `\nBeside that, ${noneFound(unmatched)}`;
};

/**
 * How many tests passed: fails with `AutomationTestsFailed`, naming each test that did
 * not pass with its errors, where one failed, did not run or did not end, where none ran, and where
 * one of the name prefixes the run was given matches no test, naming each such prefix.
 */
export const requireTestsPassed = (report: AutomationReport, prefixes: readonly string[]): Result.Result<number, AutomationTestsFailed> => {
  const passed = report.succeeded + report.succeededWithWarnings;
  const unpassed = Number.sumAll([report.failed, report.notRun, report.inProcess]);
  const unmatched = unmatchedPrefixes(Array.map(report.tests, Struct.get('fullTestPath')), prefixes);

  if (unpassed > 0) {
    return Result.fail(
      AutomationTestsFailed.make({
        message: `${unpassed} of ${counted(passed + unpassed, 'Automation test')} did not pass:${Array.join(unpassedTests(report), '')}${besideFailures(unmatched)}`,
      }),
    );
  }

  if (passed === 0) {
    return Result.fail(
      AutomationTestsFailed.make({
        message: `No Automation test ran: ${noneFound(unmatched)}`,
      }),
    );
  }

  if (Array.isReadonlyArrayNonEmpty(unmatched)) {
    return Result.fail(
      AutomationTestsFailed.make({
        message: `${counted(passed, 'Automation test')} passed, but ${noneFound(unmatched)}`,
      }),
    );
  }

  return Result.succeed(passed);
};
