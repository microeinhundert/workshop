import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { AutomationTestsFailed } from '#src/shared/model/stage-failures.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { withAutomationReport } from '#tests/helpers/stage-fixtures.ts';
import { flagRefused, lastLine, passingReport, runStage } from '#tests/helpers/stage-runs.ts';

layer(NodeServices.layer)('Test command', (it) => {
  it.effect('test --filter runs only the Automation tests whose names start with the prefix, and still takes the verdict from their report', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['test', '--filter', 'Perihelion.PlanModel'], passingReport);

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), '-ExecCmds=Automation RunTests ^Perihelion.PlanModel; SoftQuit -ReportExportPath=');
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
        asPrinted(
          AutomationTestsFailed.make({
            message: 'No Automation test ran: the engine found no test whose name starts with Perihelion.Nothing.',
          }),
        ),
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
