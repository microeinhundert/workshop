import { Array, Console, Effect, HashSet, Option, Path, pipe, Predicate, Ref, Result } from 'effect';

import { renewReflection } from '#src/shared/lib/analysis-database.ts';
import { analyseUnits, type TidySetup, type UnitsOutcome } from '#src/shared/lib/unit-analysis.ts';
import { ClangTidyFailed } from '#src/shared/model/lint-failures.ts';
import { type LintFinding, outputTail, type UnitFindings } from '#src/shared/model/lint-finding.ts';
import { findingsOf, isInHeader, isSafelyFixed, movedUnits, safeFixChecksOf, untold } from '#src/shared/model/lint-fixes.ts';

/**
 * A translation unit after its turn to be fixed: whether a fix run went through it and whether that changed a header,
 * and why clang-tidy refused its fixes, none where it applied them or the unit needed no run.
 */
interface FixTurn {
  readonly hasChangedHeader: boolean;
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
 * Applies the fixes of the safely fixed checks among a translation unit's findings that no earlier unit's run has
 * fixed, and notes them in `fixed` where clang-tidy applied them: a header's finding is fixed once, through the first
 * unit that reports it and whose fixes clang-tidy does not refuse.
 */
const takeFixTurn = (setup: TidySetup, fixed: Ref.Ref<HashSet.HashSet<LintFinding>>) => {
  return Effect.fnUntraced(function* (unit: UnitFindings) {
    const alreadyFixed = yield* Ref.get(fixed);

    const open = Array.filter(unit.findings, (finding) => {
      return isSafelyFixed(finding) && !HashSet.has(alreadyFixed, finding);
    });

    if (!Array.isReadonlyArrayNonEmpty(open)) {
      const spared: FixTurn = {
        hasChangedHeader: false,
        isRun: false,
        refused: Option.none(),
        unit,
      };

      return spared;
    }

    const refused = yield* applyFixes(setup, unit.file, safeFixChecksOf(open));

    if (Option.isNone(refused)) {
      yield* Ref.set(fixed, HashSet.union(alreadyFixed, HashSet.fromIterable(open)));
    }

    const turn: FixTurn = {
      hasChangedHeader: Option.isNone(refused) && Array.some(open, isInHeader),
      isRun: true,
      refused,
      unit,
    };

    return turn;
  });
};

/**
 * Gives a translation unit its turn to be fixed ({@link takeFixTurn}), and has the reflection headers generated again
 * where that changed a header, before clang-tidy reads another unit: the turn, or why the fix run did not finish.
 */
const fixUnit = (setup: TidySetup, fixed: Ref.Ref<HashSet.HashSet<LintFinding>>) => {
  return Effect.fnUntraced(function* (unit: UnitFindings) {
    const turn = yield* Effect.result(takeFixTurn(setup, fixed)(unit));

    if (Result.isSuccess(turn) && turn.success.hasChangedHeader) {
      yield* renewReflection(setup.engine, setup.stage);
    }

    return turn;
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
 * What is left of translation units after their turns to be fixed. Each unit a fix run went through is analysed again,
 * a refused one too, since another unit's fixes may have fixed a header it includes, and so is one unit for all those
 * that report something else in a file a fix changed ({@link movedUnits}). The others keep what they reported, but what
 * was fixed and what a unit analysed again tells of.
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
 * Applies the fixes of the safely fixed checks to analysed translation units, one unit at a time, every one to its end:
 * what is left of their findings, and the units clang-tidy did not finish or refused to fix. A refused unit whose
 * analysis after it failed is told once, with that failure.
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
