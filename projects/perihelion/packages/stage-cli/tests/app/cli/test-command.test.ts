import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { causeProblem } from '@microeinhundert/effect-kit';
import { failing, printedBy } from '@microeinhundert/test-kit';
import { Array, Effect, Latch, Number, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { AutomationTestsFailed } from '#src/features/automation-tests/model/automation-failures.ts';
import { withRunLog } from '#tests/helpers/agent-runs.ts';
import { UNMATCHED_TEST_LOG } from '#tests/helpers/crash-logs.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { flagRefused, lastLine, passingReport, runStage } from '#tests/helpers/stage-runs.ts';
import { argumentsOf, withAutomationReport, withPartReport } from '#tests/helpers/written-files.ts';

/**
 * The report of an engine in which one Automation test passed, by its name.
 */
const LOOPS_PASSED = '{"succeeded":1,"succeededWithWarnings":0,"failed":0,"notRun":0,"inProcess":0,"tests":[{"fullTestPath":"Perihelion.Score.loops","state":"Success","entries":[]}]}';

/**
 * The report of an engine that ran no Automation test.
 */
const NO_TEST_RAN = '{"succeeded":0,"succeededWithWarnings":0,"failed":0,"notRun":0,"inProcess":0,"tests":[]}';

/**
 * Runs an effect whose engines for a part of the tests each start only once as many as
 * the count are about to, so that one that waits for another to end hangs.
 */
const enginesTogether = Effect.fnUntraced(function* <Value, Failure, Requirements>(count: number, effect: Effect.Effect<Value, Failure, Requirements>) {
  const arrived = yield* Ref.make(0);
  const allArrived = yield* Latch.make();

  return yield* Effect.updateService(effect, ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
    return ChildProcessSpawner.make(
      Effect.fnUntraced(function* (command) {
        if (!Array.some(argumentsOf(command), String.startsWith('-TestPart='))) {
          return yield* spawner.spawn(command);
        }

        const now = yield* Ref.updateAndGet(arrived, Number.increment);

        if (now >= count) {
          yield* allArrived.open;
        }

        yield* allArrived.await;

        return yield* spawner.spawn(command);
      }),
    );
  });
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('Test command', (it) => {
  it.effect('test --filter runs only the Automation tests whose names start with the prefix, and still takes the verdict from their report', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['test', '--filter', 'Perihelion.PlanModel'], passingReport);

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), '-ExecCmds=Automation RunTests ^Perihelion.PlanModel; SoftQuit -ReportExportPath=');
    });
  });

  it.effect('test --parts shares the tests out among processes of the engine and counts a test two of them ran once', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['test', '--parts', '2'], (effect) => {
        return withAutomationReport(effect, LOOPS_PASSED);
      });

      const printed = yield* TestConsole.logLines;
      const engines = Array.filter(lines, String.includes('-ExecCmds=Perihelion.RunTestPart 2 '));

      assertSuccess(result, undefined);
      assert.deepStrictEqual(printed, ['passed 1 Automation test']);
      assert.lengthOf(engines, 2);
      assert.isTrue(Array.some(engines, String.includes('-TestPart=0 ')));
      assert.isTrue(Array.some(engines, String.includes('-TestPart=1 ')));
    });
  });

  it.effect('test --parts starts every part before one of them ends', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['test', '--parts', '2'], (effect) => {
        return enginesTogether(2, withAutomationReport(effect, LOOPS_PASSED));
      });

      assertSuccess(result, undefined);
    });
  });

  it.effect('test --parts fails as the first part without a report does, and tells of the others on standard error', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['test', '--parts', '2']);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const told = yield* TestConsole.errorLines;

      assert.include(causeProblem(failure), `${project}/Saved/Automation/Report/part-1`);
      assert.include(Array.join(Array.map(told, String.String), ' '), `${project}/Saved/Automation/Report/part-2`);
    });
  });

  it.effect('test --parts tells of the tests that failed in one part where another left no report', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['test', '--parts', '2'], (effect) => {
        return withPartReport(effect, 1, '{"succeeded":0,"succeededWithWarnings":0,"failed":1,"notRun":0,"inProcess":0,"tests":[{"fullTestPath":"Perihelion.Score.loops","state":"Fail","entries":[]}]}');
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const told = yield* TestConsole.errorLines;

      assert.include(causeProblem(failure), `${project}/Saved/Automation/Report/part-2`);
      assert.include(Array.join(Array.map(told, String.String), ' '), 'Perihelion.Score.loops');
    });
  });

  it.effect('test --filter fails with AutomationTestsFailed, naming the prefix, where no test starts with it', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* printedBy(
        runStage(['test', '--filter', 'Perihelion.Nothing'], withRunLog(UNMATCHED_TEST_LOG), (line) => {
          if (String.includes(line, '-AgentMode')) {
            return failing('');
          }

          return passingTools();
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(value.result));

      const message = 'No Automation test ran: the engine found no test whose name starts with Perihelion.Nothing.';

      deepStrictEqual(
        failure,
        AutomationTestsFailed.make({
          message,
        }),
      );
      assert.strictEqual(errorText, `\nERROR\n  ${message}`);
    });
  });

  it.effect('test --parts fails with AutomationTestsFailed, naming the part, where the engine found no test in one part though another ran its own', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['test', '--parts', '2'], (effect) => {
        return withRunLog(UNMATCHED_TEST_LOG)(withPartReport(effect, 1, LOOPS_PASSED));
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        AutomationTestsFailed.make({
          message: 'No Automation test ran in part 2 of 2, though the stage shares out its tests to every part: the engine found none of those it was given there. Run them again with --parts 1.',
        }),
      );
    });
  });

  it.effect('test --parts says nothing of missing tests where one part ran none and another left no report', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['test', '--parts', '2'], (effect) => {
        return withPartReport(effect, 1, NO_TEST_RAN);
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const told = yield* TestConsole.errorLines;

      assert.include(causeProblem(failure), `${project}/Saved/Automation/Report/part-2`);
      assert.notInclude(Array.join(Array.map(told, String.String), ' '), 'No Automation test ran');
    });
  });

  it.effect('test --parts names a part that ran no test beside one that left no report, where another ran its own', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['test', '--parts', '3'], (effect) => {
        return withPartReport(withPartReport(effect, 1, LOOPS_PASSED), 2, NO_TEST_RAN);
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const told = yield* TestConsole.errorLines;

      assert.include(causeProblem(failure), `${project}/Saved/Automation/Report/part-3`);
      assert.include(Array.join(Array.map(told, String.String), ' '), 'No Automation test ran in part 2 of 3, though');
    });
  });

  it.effect('test --filter refuses a prefix outside the project’s tests, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['test', '--filter', 'PlanModel'], passingReport);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.deepStrictEqual(lines, []);
      deepStrictEqual(
        failure,
        flagRefused(['stage', 'test'], {
          expected: 'Expected a name prefix of the project’s Automation tests, such as Perihelion.PlanModel',
          option: 'filter',
          value: 'PlanModel',
        }),
      );
    });
  });

  it.effect('test --filter refuses a prefix that would end the console command and start another, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['test', '--filter', 'Perihelion; Quit'], passingReport);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.deepStrictEqual(lines, []);
      deepStrictEqual(
        failure,
        flagRefused(['stage', 'test'], {
          expected: 'Expected a name prefix of the project’s Automation tests, such as Perihelion.PlanModel',
          option: 'filter',
          value: 'Perihelion; Quit',
        }),
      );
    });
  });
});
