import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { printedBy, type ProcessAnswer, signalled } from '@microeinhundert/test-kit';
import { Effect, pipe, Runtime, String } from 'effect';

import { AutomationTestsFailed, AutomationTestsUnreported } from '#src/features/automation-tests/model/automation-failures.ts';
import { runFilesStem, withEngineResult, withRunLog } from '#tests/helpers/agent-runs.ts';
import { ASSERTION_CRASH_LOG, UNCRASHED_TEST_LOG, UNMATCHED_TEST_LOG } from '#tests/helpers/crash-logs.ts';
import { CRASHED, SHORT_CRASHED_RESULT_TEXT, withCrashResult } from '#tests/helpers/crash-results.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { type EngineWrites, passingReport, runStage } from '#tests/helpers/stage-runs.ts';
import { AUTOMATION_REPORT_TEXT, withAutomationReport } from '#tests/helpers/written-files.ts';

/**
 * What `test` prints and how it ends where the engine, whose log holds no crash
 * or is the given one, ends with the given answer and has written what is given before.
 */
const endingWith = (answer: ProcessAnswer, engineWrites: EngineWrites, log = UNCRASHED_TEST_LOG) => {
  return printedBy(
    runStage(
      ['test'],
      (effect) => {
        return engineWrites(withRunLog(log)(effect));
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

layer(NodeServices.layer)('Test command, where the engine ends otherwise than it should', (it) => {
  it.effect('test passes on a report the engine wrote before it crashed as it exited, and names the result file that says so', () => {
    return Effect.gen(function* () {
      const { errorText, logLines, value } = yield* endingWith(CRASHED, (effect) => {
        return withCrashResult(passingReport(effect));
      });

      const stem = yield* runFilesStem(value.project, 'automation-tests');

      assertSuccess(value.result, undefined);
      assert.deepStrictEqual(logLines, ['passed 1 Automation test']);
      assert.strictEqual(
        errorText,
        unindent`
          The engine crashed as it exited, after the tests had written their report: The Automation tests ended with exit code 3
          The run’s result: ${stem}.result.json
          The run’s log: ${stem}.log
        `,
      );
    });
  });

  it.effect('test tells of a crash as the engine exited by what the log alone says of it, and still passes on the report of the tests', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* endingWith(CRASHED, passingReport, ASSERTION_CRASH_LOG);
      const stem = yield* runFilesStem(value.project, 'automation-tests');

      assertSuccess(value.result, undefined);
      assert.strictEqual(
        errorText,
        unindent`
          The engine crashed as it exited, after the tests had written their report: The Automation tests ended with exit code 3
          Assertion failed: (Index >= 0) & (Index < ArrayNum) [File:Runtime/Core/Public/Containers/Array.h] [Line: 1311]
          Array index out of bounds: 11 into an array of size 0
          at FFlashWarningInputSpec::Click(TSharedRef<SWidget, (ESPMode)1> const&)
          The run’s log: ${stem}.log
        `,
      );
    });
  });

  it.effect('test fails on a report that names a test that did not pass, though a signal ended the engine as it exited', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* endingWith(signalled('SIGSEGV'), (effect) => {
        return withCrashResult(withAutomationReport(effect, AUTOMATION_REPORT_TEXT));
      });

      const failure = yield* Effect.flip(Effect.fromResult(value.result));

      deepStrictEqual(
        failure,
        AutomationTestsFailed.make({
          message: unindent`
            1 of 2 Automation tests did not pass:
            - Perihelion.StageSpace.Position.places the stage upstage of the audience, along +X (Fail)
              Expected 'How far upstage' to be 4.000000, but it was 3.000000.
              Expected 'It is upstage' to be true. [/stage/Source/Perihelion/Private/Tests/StageSpaceSpec.cpp(31)]
          `,
        }),
      );
      assert.include(errorText, 'The engine crashed as it exited');
    });
  });

  it.effect('test calls no end a crash that neither a result file nor the log tells of, and still passes on the report of the tests', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* endingWith(
        {
          ...CRASHED,
          exitCode: 126,
        },
        passingReport,
      );

      const stem = yield* runFilesStem(value.project, 'automation-tests');

      assertSuccess(value.result, undefined);
      assert.strictEqual(
        errorText,
        unindent`
          The engine did not exit as it should, after the tests had written their report: The Automation tests ended with exit code 126
          The run’s log: ${stem}.log
        `,
      );
    });
  });

  it.effect.each([
    {
      answer: signalled('SIGSEGV'),
      how: 'did not exit as it should',
      message: 'with the signal SIGSEGV.',
      result: '{"reason": "ok"}',
    },
    {
      answer: CRASHED,
      how: 'crashed as it exited',
      message: 'with exit code 3',
      result: SHORT_CRASHED_RESULT_TEXT,
    },
    {
      answer: {
        ...CRASHED,
        exitCode: 125,
      },
      how: 'did not exit as it should',
      message: 'with exit code 125',
      result: '{"reason": "no_progress"}',
    },
  ])('test says beside a filter that matches no test that the engine ended $message', ({ answer, how, message, result }) => {
    return Effect.gen(function* () {
      const { errorText } = yield* endingWith(answer, (effect) => {
        return withEngineResult(result)(withRunLog(UNMATCHED_TEST_LOG)(effect));
      });

      assert.include(errorText, `The engine ${how}, after it had found no test to run: The Automation tests ended ${message}`);
      assert.include(errorText, 'No Automation test ran: the engine found no test named Perihelion.*.');
    });
  });

  it.effect('test calls an end a crash where the engine could write only its short result file', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* endingWith(CRASHED, (effect) => {
        return withEngineResult(SHORT_CRASHED_RESULT_TEXT)(passingReport(effect));
      });

      assertSuccess(value.result, undefined);
      assert.include(errorText, 'The engine crashed as it exited');
    });
  });

  it.effect('test says that no report was written where the engine ended before it wrote one, and names its result file and its log, ending with the engine’s code', () => {
    return Effect.gen(function* () {
      const { value } = yield* endingWith(CRASHED, withCrashResult);
      const { project, result } = value;
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const stem = yield* runFilesStem(project, 'automation-tests');

      const expected = AutomationTestsUnreported.make({
        exitCode: 3,
        message: unindent`
          The Automation tests ended with exit code 3
          The Automation tests left no readable report in ${project}/Saved/Automation/Report: NotFound: FileSystem.readFile (${project}/Saved/Automation/Report/index.json)
          The run’s result: ${stem}.result.json
          The run’s log: ${stem}.log
        `,
      });

      deepStrictEqual(failure, expected);
      assert.strictEqual(expected[Runtime.errorExitCode], 3);
    });
  });
});
