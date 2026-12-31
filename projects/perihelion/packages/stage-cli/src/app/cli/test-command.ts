import { atLeast } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Console, Effect, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { reportIn } from '#src/features/automation-tests/lib/test-report.ts';
import { type AutomationReport, mergedReport, requireEveryPart, requireTestsPassed } from '#src/features/automation-tests/model/automation-report.ts';
import { partReportOf, partsFor, partsOf, type TestPart } from '#src/features/automation-tests/model/test-parts.ts';
import { besideOthers, inEngineTurn } from '#src/features/engine-line/api/engine-line.ts';
import { runUnattended } from '#src/features/engine-runs/api/engine-process.ts';
import { testRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { HostCapacity } from '#src/shared/api/host-capacity.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { counted } from '#src/shared/model/counted.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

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
  readonly parts: Option.Option<number>;
}

/**
 * Prints what a failure says on standard error.
 */
const printFailure = ({ message }: { readonly message: string }) => {
  return Console.error(message);
};

/**
 * Prints which tests failed in the parts that ran some, on standard error, where another part failed as a whole.
 */
const printFailedTests = Effect.fnUntraced(function* (reports: readonly AutomationReport[], prefix: Option.Option<string>) {
  const report = mergedReport(reports);

  if (Array.isReadonlyArrayNonEmpty(report.tests)) {
    yield* Effect.fromResult(requireTestsPassed(report, prefix)).pipe(Effect.catch(printFailure));
  }
});

/**
 * One part of the tests under a name prefix, or of all of them.
 */
interface PartChoice {
  readonly part: TestPart;
  readonly prefix: Option.Option<string>;
}

/**
 * Runs one part of the tests in an engine beside the others of the turn, and gives their report.
 */
const runPart = (engine: UnrealEngine, stage: ProjectLayout, { part, prefix }: PartChoice) => {
  const run = testRun(engine, stage, {
    prefix,
    testPart: Option.some(part),
  });

  return besideOthers(runUnattended(run, reportIn(partReportOf(stage, part))));
};

/**
 * Runs the parts of the tests side by side in one turn on the engine line, each to its
 * end whatever becomes of the others, and gives their reports as one. Fails as the first
 * part that left no report does, with the failures of the others on standard error, the
 * tests that failed in those with a report among them, and where a part ran no test but another did.
 */
const runParts = Effect.fnUntraced(function* (prefix: Option.Option<string>, parts: number) {
  const { engine, stage } = yield* builtStage;
  const hostCapacity = yield* HostCapacity;

  const runs = Effect.partition(
    partsOf(parts, hostCapacity),
    (part) => {
      return runPart(engine, stage, {
        part,
        prefix,
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  const [reports, failures] = yield* inEngineTurn(`The Automation tests in ${parts} parts`, runs);

  if (Array.isReadonlyArrayNonEmpty(failures)) {
    yield* Effect.forEach(Array.tailNonEmpty(failures), printFailure, {
      concurrency: 1,
      discard: true,
    });
    yield* printFailedTests(reports, prefix);

    return yield* Array.headNonEmpty(failures);
  }

  return yield* Effect.fromResult(requireEveryPart(reports)).pipe(
    Effect.tapError(() => {
      return printFailedTests(reports, prefix);
    }),
  );
});

/**
 * Runs the tests in one process of the engine, and gives their report.
 */
const runWhole = Effect.fnUntraced(function* (prefix: Option.Option<string>) {
  const { engine, stage } = yield* builtStage;

  return yield* runUnattended(
    testRun(engine, stage, {
      prefix,
      testPart: Option.none(),
    }),
    reportIn(stage.automationReport),
  );
});

/**
 * How many processes of the engine share out the tests: the number asked for; one for
 * those under a prefix, which start sooner so; and for every test as many as the
 * machine holds ({@link partsFor}), since a test leaves all cores but one or two idle.
 */
const partCount = Effect.fnUntraced(function* (filter: Option.Option<string>, asked: Option.Option<number>) {
  const hostCapacity = yield* HostCapacity;

  if (Option.isSome(asked)) {
    return asked.value;
  }

  if (Option.isSome(filter)) {
    return 1;
  }

  return partsFor(hostCapacity);
});

/**
 * Runs the project's Automation tests, every one or those under a name prefix, and passes on the report they wrote,
 * the one verdict on a Mac, where the engine ends with 0 whatever the tests did: fails with `AutomationTestsFailed`
 * where a test did not pass or none ran, and as `reportIn` does where the engine ended before it had written one.
 */
const test = Effect.fn('test')(function* ({ filter, parts }: TestFlags) {
  const count = yield* partCount(filter, parts);
  const report = yield* count === 1 ? runWhole(filter) : runParts(filter, count);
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
    parts: schemaFlag(Primitive.Int, 'parts', Schema.Int.check(atLeast(1))).pipe(
      Flag.optional,
      Flag.withMetavar('number'),
      Flag.withDescription('Share the tests out among this many processes of the engine, about 7 GiB of memory each (default: as many as the machine holds, and 1 with --filter)'),
    ),
  },
  test,
).pipe(Command.withDescription("Run the project's Automation tests (Perihelion.*) headless, without rendering, and pass on their report"));
