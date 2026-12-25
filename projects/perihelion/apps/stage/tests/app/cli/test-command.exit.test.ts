import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { printedBy, type ProcessAnswer, signalled } from '@microeinhundert/test-kit';
import { Effect, pipe, Runtime, String } from 'effect';
import { TestClock } from 'effect/testing';

import { AutomationTestsFailed, AutomationTestsUnreported } from '#src/shared/model/stage-failures.ts';
import { runFilesStem, withRunLog } from '#tests/helpers/agent-runs.ts';
import { UNCRASHED_TEST_LOG } from '#tests/helpers/crash-logs.ts';
import { CRASH_REPORT, CRASHED, withCrashReport, withCrashReportMidRun, withEarlierCrashReport } from '#tests/helpers/crash-reports.ts';
import { AUTOMATION_REPORT_TEXT, passingTools, withAutomationReport } from '#tests/helpers/stage-fixtures.ts';
import { type EngineWrites, passingReport, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * What `test` prints and how it ends where the engine, whose log holds no crash, ends with the given answer and has
 * written what is given before.
 */
const endingWith = (answer: ProcessAnswer, engineWrites: EngineWrites) => {
  return printedBy(
    runStage(
      ['test'],
      (effect) => {
        return engineWrites(withRunLog(UNCRASHED_TEST_LOG)(effect));
      },
      (line) => {
        if (pipe(line, String.includes('-AgentMode'))) {
          return answer;
        }

        return passingTools();
      },
    ),
  );
};

/**
 * A moment after every file a test writes, milliseconds: the start of the year 2100.
 */
const AFTER_EVERY_REPORT = 4_102_444_800_000;

// A test clock per case, since one moves its own.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Test command, where the engine ends otherwise than it should', (it) => {
  it.effect('test passes on a report the engine wrote before it crashed as it exited, and names its crash report', () => {
    return Effect.gen(function* () {
      const { errorText, logLines, value } = yield* endingWith(CRASHED, (effect) => {
        return withCrashReportMidRun(passingReport(effect));
      });

      assertSuccess(value.result, undefined);
      assert.deepStrictEqual(logLines, ['passed 1 Automation test']);
      assert.strictEqual(
        errorText,
        unindent`
          The engine crashed as it exited, after the tests had written their report: The Automation tests ended with exit code 3
          The crash report: ${value.project}/Saved/Crashes/${CRASH_REPORT}
        `,
      );
    });
  });

  it.effect('test fails on a report that names a test that did not pass, though a signal ended the engine as it exited', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* endingWith(signalled('SIGSEGV'), (effect) => {
        return withCrashReport(withAutomationReport(effect, AUTOMATION_REPORT_TEXT));
      });

      const failure = yield* Effect.flip(Effect.fromResult(value.result));

      deepStrictEqual(
        failure,
        AutomationTestsFailed.make({
          message: '1 of 2 Automation tests did not pass: Perihelion.StageSpace.Position.places the stage upstage of the audience, along +X (Fail).',
        }),
      );
      assert.include(errorText, `The crash report: ${value.project}/Saved/Crashes/${CRASH_REPORT}`);
    });
  });

  it.effect('test calls no end a crash that left no crash report, and still passes on the report of the tests', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* endingWith(
        {
          ...CRASHED,
          exitCode: 126,
        },
        passingReport,
      );

      assertSuccess(value.result, undefined);
      assert.strictEqual(errorText, 'The engine did not exit as it should, after the tests had written their report: The Automation tests ended with exit code 126');
    });
  });

  it.effect('test names no crash report written before the run started, which an earlier process of the same id left', () => {
    return Effect.gen(function* () {
      yield* TestClock.setTime(AFTER_EVERY_REPORT);

      const { errorText, value } = yield* endingWith(CRASHED, (effect) => {
        return withEarlierCrashReport(passingReport(effect));
      });

      assertSuccess(value.result, undefined);
      assert.strictEqual(errorText, 'The engine did not exit as it should, after the tests had written their report: The Automation tests ended with exit code 3');
    });
  });

  it.effect('test says that no report was written where the engine ended before it wrote one, and names its crash report and its log, ending with the engine’s code', () => {
    return Effect.gen(function* () {
      const { value } = yield* endingWith(CRASHED, withCrashReport);
      const { project, result } = value;
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const stem = yield* runFilesStem(project, 'automation-tests');

      const expected = AutomationTestsUnreported.make({
        exitCode: 3,
        message: unindent`
          The Automation tests ended with exit code 3
          The Automation tests left no readable report in ${project}/Saved/Automation/Report: NotFound: FileSystem.readFile (${project}/Saved/Automation/Report/index.json)
          The crash report: ${project}/Saved/Crashes/${CRASH_REPORT}
          The run’s log: ${stem}.log
        `,
      });

      deepStrictEqual(failure, expected);
      assert.strictEqual(expected[Runtime.errorExitCode], 3);
    });
  });
});
