import { Array, Console, Effect, Function, HashSet, Option, Path, pipe, Predicate, Ref, Result } from 'effect';

import { renewReflection } from '#src/features/source-lint/lib/analysis-database.ts';
import { analyseUnits, type TidySetup, type UnitFailure, type UnitsOutcome } from '#src/features/source-lint/lib/unit-analysis.ts';
import { ClangTidyFailed } from '#src/features/source-lint/model/lint-failures.ts';
import { type LintFinding, outputTail, type UnitFindings } from '#src/features/source-lint/model/lint-finding.ts';
import { findingsOf, isInHeader, isSafelyFixed, movedUnits, safeFixChecksOf, untold } from '#src/features/source-lint/model/lint-fixes.ts';

/**
 * A translation unit after its turn to be fixed: whether a fix run went through it, and why clang-tidy refused its
 * fixes, none where it applied them or the unit needed no run.
 */
interface FixTurn {
  readonly isRun: boolean;
  readonly refused: Option.Option<ClangTidyFailed>;
  readonly unit: UnitFindings;
}

/**
 * Applies the fixes of the given checks to a translation unit: the refusal, quoting clang-tidy, where it ends with
 * another code than 0, as it does for a unit that does not compile, and none where it applied them.
 */
const applyFixes = Effect.fnUntraced(function* ({ clangTidy, database, stage: { root } }: TidySetup, file: string, fixes: readonly string[]) {
  const path = yield* Path.Path;
  const checks = Array.join(fixes, ', ');
  const name = path.relative(root, file);

  const { exitCode, output } = yield* clangTidy.run({
    database,
    file,
    fixes: Option.some(fixes),
    root,
  });

  if (exitCode !== 0) {
    return Option.some(
      ClangTidyFailed.make({
        file,
        message: `clang-tidy refused to fix ${checks} in ${name}: it ended with exit code ${exitCode}.`,
        output: outputTail(output),
      }),
    );
  }

  yield* Console.log(`fixed ${checks} through ${name}`);

  return Option.none<ClangTidyFailed>();
});

/**
 * Applies the fixes of the open findings of a translation unit, those of the safely fixed checks that no earlier unit's
 * run has fixed, and notes them in `fixed` where clang-tidy applied them: the turn, or why the fix run did not finish.
 */
const takeFixTurn = (setup: TidySetup, fixed: Ref.Ref<HashSet.HashSet<LintFinding>>) => {
  return Effect.fnUntraced(function* (unit: UnitFindings, open: readonly LintFinding[]) {
    const refused = yield* applyFixes(setup, unit.file, safeFixChecksOf(open));

    if (Option.isNone(refused)) {
      yield* Ref.update(fixed, HashSet.union(HashSet.fromIterable(open)));
    }

    const turn: FixTurn = {
      isRun: true,
      refused,
      unit,
    };

    return turn;
  }, Effect.result);
};

/**
 * Whether the run of a turn may have written the files its findings are in: clang-tidy writes none where it refuses
 * the fixes, and a run that did not finish may have written them before it stopped.
 */
const mayHaveWritten = Result.match({
  onFailure: Function.constTrue,
  onSuccess: ({ refused }: FixTurn) => {
    return Option.isNone(refused);
  },
});

/**
 * Ends a turn that fixes a header with the reflection headers generated again where its run may have written the
 * header, before clang-tidy reads another unit. Where the lint stops before that, by an interruption or because the
 * build tool cannot generate them, says on standard error that they may be stale and which command renews them.
 */
const withReflection = ({ engine, stage }: TidySetup, unit: UnitFindings) => {
  return <Failure, Requirements>(turn: Effect.Effect<Result.Result<FixTurn, UnitFailure>, Failure, Requirements>) => {
    return turn.pipe(
      Effect.tap((taken) => {
        return Effect.when(renewReflection(engine, stage), Effect.succeed(mayHaveWritten(taken)));
      }),
      Effect.onError(
        Effect.fnUntraced(function* () {
          const path = yield* Path.Path;

          yield* Console.error(
            `The lint stopped while it fixed a header through ${path.relative(stage.root, unit.file)}, so the reflection headers may be stale, and clang-tidy then reports errors that are none: run \`npm run unreal:build\`, which generates them again.`,
          );
        }),
      ),
    );
  };
};

/**
 * Gives a translation unit its turn to be fixed ({@link takeFixTurn}), which spares
 * it a run where it has no open finding: a header's finding is fixed once, through
 * the first unit that reports it and whose fixes clang-tidy does not refuse.
 */
const fixUnit = (setup: TidySetup, fixed: Ref.Ref<HashSet.HashSet<LintFinding>>) => {
  return Effect.fnUntraced(function* (unit: UnitFindings) {
    const alreadyFixed = yield* Ref.get(fixed);

    const open = Array.filter(unit.findings, (finding) => {
      return isSafelyFixed(finding) && !HashSet.has(alreadyFixed, finding);
    });

    if (!Array.isReadonlyArrayNonEmpty(open)) {
      const spared: FixTurn = {
        isRun: false,
        refused: Option.none(),
        unit,
      };

      return Result.succeed(spared);
    }

    const turn = takeFixTurn(setup, fixed)(unit, open);

    if (!Array.some(open, isInHeader)) {
      return yield* turn;
    }

    return yield* withReflection(setup, unit)(turn);
  });
};

/**
 * Something the lint knows of a translation unit: its findings, or a failure.
 */
interface OfUnit {
  readonly file: string;
}

/**
 * The source file of a translation unit.
 */
const fileOf = ({ file }: OfUnit) => {
  return file;
};

/**
 * Whether something is of one of the translation units the given ones are of.
 */
const isAmong = (units: readonly OfUnit[]) => {
  const files = HashSet.fromIterable(Array.map(units, fileOf));

  return ({ file }: OfUnit) => {
    return HashSet.has(files, file);
  };
};

/**
 * Whether a fix run went through the unit in its turn.
 */
const isRunTurn = ({ isRun }: FixTurn) => {
  return isRun;
};

/**
 * The translation units of turns.
 */
const unitsOf = (turns: readonly FixTurn[]) => {
  return Array.map(turns, ({ unit }) => {
    return unit;
  });
};

/**
 * What is left of translation units after their turns to be fixed. Each unit a fix run went through is
 * analysed again, a refused one too, since another unit's fixes may have fixed a header it includes, and
 * so is one unit for all those that report something else in a file a fix changed ({@link movedUnits}).
 * The others keep what they reported, but what was fixed and what a unit analysed again tells of.
 */
const leftAfterFixes = Effect.fnUntraced(function* (setup: TidySetup, turns: readonly FixTurn[], fixed: HashSet.HashSet<LintFinding>) {
  const run = unitsOf(Array.filter(turns, isRunTurn));
  const spared = unitsOf(Array.filter(turns, Predicate.not(isRunTurn)));
  const again = Array.appendAll(run, movedUnits(spared, findingsOf(run), fixed));
  const analysed = yield* analyseUnits(setup, Array.map(again, fileOf));
  const told = findingsOf(Array.filter(again, isAmong(analysed.units)));
  const kept = Array.filter(spared, Predicate.not(isAmong(again)));

  const left: UnitsOutcome = {
    failed: analysed.failed,
    units: Array.appendAll(analysed.units, untold(kept, HashSet.union(told, fixed))),
  };

  return left;
});

/**
 * Applies the fixes of the safely fixed checks to analysed translation units, one unit at a time,
 * every one to its end: what is left of their findings, and the units clang-tidy did not finish or
 * refused to fix. A refused unit whose analysis after it failed is told once, with that failure.
 */
export const fixUnits = Effect.fn('fixUnits')(function* (setup: TidySetup, analysed: readonly UnitFindings[]) {
  const fixed = yield* Ref.make(HashSet.empty<LintFinding>());

  const taken = yield* Effect.forEach(analysed, fixUnit(setup, fixed), {
    concurrency: 1,
  });

  const [turns, unfinished] = Array.separate(taken);

  const fixedFindings = yield* Ref.get(fixed);
  const left = yield* leftAfterFixes(setup, turns, fixedFindings);

  const refusals = Array.getSomes(
    Array.map(turns, (turn) => {
      return turn.refused;
    }),
  );

  const refused = Array.filter(refusals, Predicate.not(isAmong(left.failed)));

  const outcome: UnitsOutcome = {
    failed: pipe(unfinished, Array.appendAll(left.failed), Array.appendAll(refused)),
    units: left.units,
  };

  return outcome;
});
