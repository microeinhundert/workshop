import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { causeProblem } from '@microeinhundert/effect-kit';
import { Array, Effect, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { AutomationTestsFailed } from '#src/features/automation-tests/model/automation-failures.ts';
import { withAutomationReport, withFirstPartReport } from '#tests/helpers/stage-fixtures.ts';
import { flagRefused, lastLine, passingReport, runStage } from '#tests/helpers/stage-runs.ts';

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
        return withAutomationReport(effect, '{"succeeded":1,"succeededWithWarnings":0,"failed":0,"notRun":0,"inProcess":0,"tests":[{"fullTestPath":"Perihelion.Score.loops","state":"Success"}]}');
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
        return withFirstPartReport(effect, '{"succeeded":0,"succeededWithWarnings":0,"failed":1,"notRun":0,"inProcess":0,"tests":[{"fullTestPath":"Perihelion.Score.loops","state":"Fail"}]}');
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const told = yield* TestConsole.errorLines;

      assert.include(causeProblem(failure), `${project}/Saved/Automation/Report/part-2`);
      assert.include(Array.join(Array.map(told, String.String), ' '), 'Perihelion.Score.loops');
    });
  });

  it.effect('test --filter fails with AutomationTestsFailed, naming the prefix, where no test starts with it', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['test', '--filter', 'Perihelion.Nothing'], (effect) => {
        return withAutomationReport(effect, '{"succeeded":0,"succeededWithWarnings":0,"failed":0,"notRun":0,"inProcess":0,"tests":[]}');
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        AutomationTestsFailed.make({
          message: 'No Automation test ran: the engine found no test whose name starts with Perihelion.Nothing.',
        }),
      );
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
