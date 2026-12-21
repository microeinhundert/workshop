import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { readAutomationReport } from '#src/shared/api/automation-report.ts';
import { clearEngineOutput } from '#src/shared/api/engine-output.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { requireTestsPassed } from '#src/shared/model/automation-report.ts';
import { counted } from '#src/shared/model/counted.ts';
import { testRun } from '#src/shared/model/engine-runs.ts';

/**
 * Runs the project's Automation tests and passes on the report they wrote, the one verdict on the Mac, where the engine
 * ends with 0 whatever the tests did: fails with `AutomationTestsFailed` where a test did not pass or none ran.
 */
const test = Effect.fn('test')(function* () {
  const { engine, stage } = yield* builtStage;

  yield* clearEngineOutput(stage.automationReport);
  yield* runEngine(testRun(engine, stage));

  const report = yield* readAutomationReport(stage.automationReport);
  const passed = yield* Effect.fromResult(requireTestsPassed(report));

  yield* Console.log(`passed ${counted(passed, 'Automation test')}`);
});

/**
 * `test`: runs the project's Automation tests.
 */
export const testCommand = Command.make('test', {}, test).pipe(Command.withDescription("Run the project's Automation tests (Perihelion.*) headless, without rendering, and pass on their report"));
