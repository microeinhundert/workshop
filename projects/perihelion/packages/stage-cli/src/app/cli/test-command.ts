import { atLeast } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Console, Effect, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { reportIn } from '#src/features/automation-tests/lib/test-report.ts';
import { type AutomationReport, idleParts, mergedReport, type PartReport, requireTestsPassed } from '#src/features/automation-tests/model/automation-report.ts';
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
 * Prints on standard error what else failed where a part failed as a whole:
 * the other parts that did, and the tests in those that ran some.
 */
const printOthers = Effect.fnUntraced(function* (
  failures: readonly {
    readonly message: string;
  }[],
  report: AutomationReport,
  prefix: Option.Option<string>,
) {
  yield* Effect.forEach(failures, printFailure, {
    concurrency: 1,
    discard: true,
  });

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
const runPart = Effect.fnUntraced(function* (engine: UnrealEngine, stage: ProjectLayout, { part, prefix }: PartChoice) {
  const run = testRun(engine, stage, {
    prefix,
    testPart: Option.some(part),
  });

  const reported: PartReport = {
    report: yield* besideOthers(runUnattended(run, reportIn(partReportOf(stage, part)))),
    testPart: part,
  };

  return reported;
});

/**
 * Runs the parts of the tests side by side in one turn on the engine line, each to its
 * end whatever becomes of the others, and gives their reports as one. Fails as the first
 * part that left no report does, or else as {@link idleParts} says where one ran no test but another
 * did, with the other failures on standard error, the tests that failed in the parts among them.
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

  const [reported, unreported] = yield* inEngineTurn(`The Automation tests in ${parts} parts`, runs);
  const failures = [...unreported, ...Option.toArray(idleParts(reported))];

  const report = mergedReport(
    Array.map(reported, (part) => {
      return part.report;
    }),
  );

  if (Array.isReadonlyArrayNonEmpty(failures)) {
    yield* printOthers(Array.tailNonEmpty(failures), report, prefix);

    return yield* Array.headNonEmpty(failures);
  }

  return report;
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
