import { Console, Effect, Function, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { readAutomationReport } from '#src/shared/api/automation-report.ts';
import { inEngineTurn } from '#src/shared/api/engine-line.ts';
import { readRunLog } from '#src/shared/api/engine-log.ts';
import { clearEngineOutput } from '#src/shared/api/engine-output.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { dropMarkers, runFilesOf, writingInto } from '#src/shared/api/run-files.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { crashOf } from '#src/shared/model/automation-crash.ts';
import { requireTestsPassed } from '#src/shared/model/automation-report.ts';
import { counted } from '#src/shared/model/counted.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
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
 * Recovers no failure of a run, but tells the crash behind it where the log the run wrote holds one: a crash leaves no
 * report and ends the engine with a code or a signal that names no Spec. Without a crash in it, or without a log that
 * can be read, the failure stays the one it was; so does that of a run that may still go on (`EngineRunUnfinished`),
 * which says so.
 */
const tellingCrash = (file: string) => {
  return Effect.fnUntraced(function* <Failure>(failure: Failure) {
    const log = yield* Effect.option(readRunLog(file));

    const crash = Option.flatMap(log, (text) => {
      return crashOf(text, file);
    });

    return yield* Effect.fail(Option.getOrElse(crash, Function.constant(failure)));
  });
};

/**
 * Runs the engine's run of the tests, with a log and a result file of its own, into an empty report folder and reads
 * the report it wrote, all in the run's own turn, since every test run of the checkout writes the same folder. Fails
 * with `AutomationTestsCrashed`, naming the Spec that ran and what went wrong, where the engine crashed.
 */
const reportOf = Effect.fnUntraced(function* (run: EngineRun, folder: string) {
  const files = yield* runFilesOf(run);

  yield* clearEngineOutput(folder);

  return yield* runEngine(writingInto(run, files)).pipe(
    Effect.andThen(dropMarkers(files.result)),
    Effect.andThen(readAutomationReport(folder)),
    Effect.catchTag(['AutomationReportUnreadable', 'EngineRunFailed', 'EngineRunSignalled', 'EngineRunTimedOut'], tellingCrash(files.log)),
  );
});

/**
 * Runs the project's Automation tests, every one or those under a name prefix, and passes on the report they wrote,
 * the one verdict on the Mac, where the engine ends with 0 whatever the tests did: fails with `AutomationTestsFailed`
 * where a test did not pass or none ran, and with `AutomationTestsCrashed` where the engine crashed.
 */
const test = Effect.fn('test')(function* ({ filter }: TestFlags) {
  const { engine, stage } = yield* builtStage;
  const run = testRun(engine, stage, filter);
  const report = yield* inEngineTurn(run.title, reportOf(run, stage.automationReport));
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
