import { Console, Effect, type Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { readAutomationReport } from '#src/shared/api/automation-report.ts';
import { runEngineInTurn } from '#src/shared/api/engine-line.ts';
import { clearEngineOutput } from '#src/shared/api/engine-output.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { requireTestsPassed } from '#src/shared/model/automation-report.ts';
import { counted } from '#src/shared/model/counted.ts';
import { testRun } from '#src/shared/model/engine-runs.ts';

/**
 * A name prefix of the project's Automation tests (`Perihelion.PlanModel`): `Perihelion` and names joined by dots,
 * which keeps the run to the project's tests and the console command it goes into to one command.
 */
const TestPrefix = Schema.String.check(
  Schema.isPattern(/^Perihelion(?:\.\w+)*$/u, {
    expected: 'a name prefix of the project’s Automation tests, such as Perihelion.PlanModel',
  }),
);

/**
 * The flags of `test`.
 */
interface TestFlags {
  readonly filter: Option.Option<string>;
}

/**
 * Runs the project's Automation tests, every one or those under a name prefix, and passes on the report they wrote,
 * the one verdict on the Mac, where the engine ends with 0 whatever the tests did: fails with `AutomationTestsFailed`
 * where a test did not pass or none ran.
 */
const test = Effect.fn('test')(function* ({ filter }: TestFlags) {
  const { engine, stage } = yield* builtStage;

  yield* clearEngineOutput(stage.automationReport);
  yield* runEngineInTurn(testRun(engine, stage, filter));

  const report = yield* readAutomationReport(stage.automationReport);
  const passed = yield* Effect.fromResult(requireTestsPassed(report, filter));

  yield* Console.log(`passed ${counted(passed, 'Automation test')}`);
});

/**
 * `test`: runs the project's Automation tests.
 */
export const testCommand = Command.make(
  'test',
  {
    filter: schemaFlag(Primitive.String, 'filter', TestPrefix).pipe(Flag.optional, Flag.withMetavar('Perihelion.Name'), Flag.withDescription('Run only the tests whose full names start with this prefix (Perihelion.PlanModel), and still pass on their report')),
  },
  test,
).pipe(Command.withDescription("Run the project's Automation tests (Perihelion.*) headless, without rendering, and pass on their report"));
