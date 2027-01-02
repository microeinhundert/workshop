import { atLeast } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Console, Effect, Number, Option, Schema, Struct } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { dealBy, rememberedSeconds, rememberSeconds } from '#src/features/automation-tests/api/test-seconds.ts';
import { partReportIn, reportIn } from '#src/features/automation-tests/lib/test-report.ts';
import { type AutomationReport, idleParts, mergedReport, type PartReport, requireTestsPassed } from '#src/features/automation-tests/model/automation-report.ts';
import { partReportOf, partsFor, partsOf, type TestPart } from '#src/features/automation-tests/model/test-parts.ts';
import { partsWorth, type TestSeconds } from '#src/features/automation-tests/model/test-seconds.ts';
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
  readonly parts: Option.Option<number>;
  readonly prefixes: readonly string[];
}

/**
 * Prints what a failure says on standard error.
 */
const printFailure = ({ message }: { readonly message: string }) => {
  return Console.error(message);
};

/**
 * Prints on standard error what else failed where a part failed as a whole: the other parts that did, and
 * the tests in those that ran some. A name prefix without a test is left out, since a part that failed may have had it.
 */
const printOthers = Effect.fnUntraced(function* (
  failures: readonly {
    readonly message: string;
  }[],
  report: AutomationReport,
) {
  yield* Effect.forEach(failures, printFailure, {
    concurrency: 1,
    discard: true,
  });

  if (Array.isReadonlyArrayNonEmpty(report.tests)) {
    yield* Effect.fromResult(requireTestsPassed(report, [])).pipe(Effect.catch(printFailure));
  }
});

/**
 * One part of the tests under some name prefixes, or of all of them.
 */
interface PartChoice {
  readonly part: TestPart;
  readonly prefixes: readonly string[];
}

/**
 * Runs one part of the tests in an engine beside the others of the turn, and
 * gives their report, or none where the stage had no test to give it.
 */
const runPart = Effect.fnUntraced(function* (engine: UnrealEngine, stage: ProjectLayout, { part, prefixes }: PartChoice) {
  const run = testRun(engine, stage, {
    prefixes,
    testPart: Option.some(part),
  });

  const report = yield* besideOthers(runUnattended(run, partReportIn(partReportOf(stage, part))));

  return Option.map(report, (own): PartReport => {
    return {
      report: own,
      testPart: part,
    };
  });
});

/**
 * A run of the tests in several parts: how many, the name prefixes, and how long tests take, by which they are dealt.
 */
interface SharedRun {
  readonly parts: number;
  readonly prefixes: readonly string[];
  readonly seconds: TestSeconds;
}

/**
 * Runs the parts of the tests side by side in one turn on the engine line, each to its
 * end whatever becomes of the others, and gives their reports as one. Fails as the first
 * part that left no report does, or else as {@link idleParts} says where one ran no test but another
 * did, with the other failures on standard error, the tests that failed in the parts among them.
 */
const runParts = Effect.fnUntraced(function* (engine: UnrealEngine, stage: ProjectLayout, { parts, prefixes, seconds }: SharedRun) {
  const hostCapacity = yield* HostCapacity;

  const runs = Effect.partition(
    partsOf(parts, hostCapacity),
    (part) => {
      return runPart(engine, stage, {
        part,
        prefixes,
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  const [ended, unreported] = yield* inEngineTurn(`The Automation tests in ${parts} parts`, Effect.andThen(dealBy(stage, seconds), runs));
  const reported = Array.getSomes(ended);
  const failures = [...unreported, ...Option.toArray(idleParts(reported))];
  const report = mergedReport(Array.map(reported, Struct.get('report')));

  if (Array.isReadonlyArrayNonEmpty(failures)) {
    yield* printOthers(Array.tailNonEmpty(failures), report);

    return yield* Array.headNonEmpty(failures);
  }

  return report;
});

/**
 * Runs the tests in one process of the engine, and gives their report.
 */
const runWhole = (engine: UnrealEngine, stage: ProjectLayout, prefixes: readonly string[]) => {
  const run = testRun(engine, stage, {
    prefixes,
    testPart: Option.none(),
  });

  return runUnattended(run, reportIn(stage.automationReport));
};

/**
 * How many processes of the engine share out the tests: the number asked for; for every test as
 * many as the machine holds ({@link partsFor}), since a test leaves all cores but one or two idle;
 * and for those under some prefixes no more of them than are worth their start ({@link partsWorth}).
 */
const partCount = Effect.fnUntraced(function* ({ parts, prefixes }: TestFlags, seconds: TestSeconds) {
  const hostCapacity = yield* HostCapacity;
  const held = partsFor(hostCapacity);

  return Option.getOrElse(parts, () => {
    if (Array.isReadonlyArrayEmpty(prefixes)) {
      return held;
    }

    return Number.min(held, partsWorth(seconds, prefixes));
  });
});

/**
 * Runs the project's Automation tests, every one or those under some name prefixes, and passes
 * on the report they wrote, the one verdict on a Mac, where the engine ends with 0 whatever
 * the tests did: fails with `AutomationTestsFailed` where a test did not pass, none ran or a
 * prefix names none, and as `reportIn` does where the engine ended before it had written one.
 * Remembers how long the tests took for the next run, and only says so where it cannot.
 */
const test = Effect.fn('test')(function* (flags: TestFlags) {
  const prefixes = Array.dedupe(flags.prefixes);
  const { engine, stage } = yield* builtStage;
  const seconds = yield* rememberedSeconds(stage);

  const parts = yield* partCount(
    {
      parts: flags.parts,
      prefixes,
    },
    seconds,
  );

  const shared = {
    parts,
    prefixes,
    seconds,
  };

  const report = yield* parts === 1 ? runWhole(engine, stage, prefixes) : runParts(engine, stage, shared);

  yield* rememberSeconds(stage, report, Array.isReadonlyArrayEmpty(prefixes)).pipe(Effect.catch(printFailure));

  const passed = yield* Effect.fromResult(requireTestsPassed(report, prefixes));

  yield* Console.log(`passed ${counted(passed, 'Automation test')}`);
});

/**
 * `test`: runs the project's Automation tests.
 */
export const testCommand = Command.make(
  'test',
  {
    parts: schemaFlag(Primitive.Int, 'parts', Schema.Int.check(atLeast(1))).pipe(
      Flag.optional,
      Flag.withMetavar('number'),
      Flag.withDescription('Share the tests out among this many processes of the engine, about 7 GiB of memory each (default: as many as the machine holds, and with --filter no more than the tests are worth by how long they took the last time)'),
    ),
    prefixes: schemaFlag(Primitive.String, 'filter', TestPrefix).pipe(
      Flag.atLeast(0),
      Flag.withMetavar('Perihelion.Name'),
      Flag.withDescription('Run only the tests whose full names start with this prefix (Perihelion.PlanModel), and still pass on their report; repeatable, all in one run, which fails where a prefix names no test'),
    ),
  },
  test,
).pipe(Command.withDescription("Run the project's Automation tests (Perihelion.*) headless, without rendering, and pass on their report"));
