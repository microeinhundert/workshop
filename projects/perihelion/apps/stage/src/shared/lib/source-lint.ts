import { Array, Console, Effect, Option, Path } from 'effect';
import { CliError } from 'effect/cli';

import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { analysisUnits } from '#src/shared/lib/analysis-database.ts';
import { readyStage } from '#src/shared/lib/stage-readiness.ts';
import type { FoundClangTidy, TidyRun } from '#src/shared/model/clang-tidy-port.ts';
import { counted } from '#src/shared/model/counted.ts';
import { ClangTidyFailed, type ClangTidyTimedOut, LintFindingsReported, LintUnitsFailed } from '#src/shared/model/lint-failures.ts';
import { findingsIn, isCompileError, type LintFinding, outputTail, printedFinding, sortedFindings } from '#src/shared/model/lint-finding.ts';
import { isSafelyFixed, safeFixChecksOf } from '#src/shared/model/lint-fixes.ts';

/**
 * How many translation units clang-tidy analyses at once: one per performance core of the M2 Max, which analyses the
 * stage's three hundred units in about eleven minutes so.
 */
const LINT_CONCURRENCY = 8;

/**
 * Why clang-tidy has no verdict on a translation unit.
 */
type UnitFailure = ClangTidyFailed | ClangTidyTimedOut;

/**
 * What a run of clang-tidy over one translation unit found.
 */
interface UnitFindings {
  readonly file: string;
  readonly findings: readonly LintFinding[];
}

/**
 * A translation unit after the fix pass: what is left of its findings, and why clang-tidy refused its fixes, none where
 * it applied them or the unit had none to apply. A refused unit's findings, like a fixed unit's, are those of an
 * analysis run after its fix run, so a finding in a shared header that an earlier unit's fixes fixed is not among
 * them.
 */
interface FixOutcome {
  readonly left: UnitFindings;
  readonly refused: Option.Option<ClangTidyFailed>;
}

/**
 * Translation units after a pass of clang-tidy: what it found in those it had a verdict on, and why it had none on (or
 * refused to fix) the others.
 */
interface UnitsOutcome {
  readonly failed: readonly UnitFailure[];
  readonly units: readonly UnitFindings[];
}

/**
 * The translation units of a lint as it ends, and how many units the project has.
 */
interface LintOutcome extends UnitsOutcome {
  readonly total: number;
}

/**
 * A translation unit after the fix pass, with what is left of its findings.
 */
const leftUnit = (left: UnitFindings) => {
  const outcome: FixOutcome = {
    left,
    refused: Option.none(),
  };

  return outcome;
};

/**
 * A translation unit whose fixes clang-tidy refused in the given run, with what is left of its findings and the
 * refusal, quoting clang-tidy.
 */
const refusedUnit = (message: string, run: TidyRun) => {
  return (left: UnitFindings) => {
    const outcome: FixOutcome = {
      left,
      refused: Option.some(
        ClangTidyFailed.make({
          file: left.file,
          message,
          output: outputTail(run.output),
        }),
      ),
    };

    return outcome;
  };
};

/**
 * Analyses one translation unit with clang-tidy, reading the compile database in the given folder: what it found in
 * the project's C++. A compile error there is a finding of its own; where clang-tidy ends with another code than 0 and
 * none of the findings is one, it fails with `ClangTidyFailed`, naming the file relative to the project, whatever else
 * it found: a crash, or a compile error it places in an engine header (a template instantiated for a type the unit has
 * only declared), leaves the rest of the unit unread.
 */
const findingsOfUnit = (clangTidy: FoundClangTidy, root: string, database: string) => {
  return Effect.fnUntraced(function* (file: string) {
    const path = yield* Path.Path;

    const run = yield* clangTidy.run({
      database,
      file,
      fixes: Option.none(),
      root,
    });

    const findings = findingsIn(run.output, root);

    if (run.exitCode !== 0 && !Array.some(findings, isCompileError)) {
      return yield* ClangTidyFailed.make({
        file,
        message: `clang-tidy ended with exit code ${run.exitCode} on ${path.relative(root, file)}, with no compile error among its findings.`,
        output: outputTail(run.output),
      });
    }

    const unit: UnitFindings = {
      file,
      findings,
    };

    return unit;
  });
};

/**
 * Applies the fixes of the safely fixed checks among a translation unit's findings, then analyses it again: what is
 * left. A unit with no such finding is left as it is. Where clang-tidy refuses the fixes (it ends with another code
 * than 0 for a unit that does not compile, and applies none), the unit is analysed again all the same, since an earlier
 * unit's fixes may have fixed a header it includes, and what is left stands beside the refusal, a `ClangTidyFailed`
 * quoting clang-tidy. Where the analysis after the fix run fails, its failure stands for the unit.
 */
const fixedUnit = (clangTidy: FoundClangTidy, root: string, database: string) => {
  return Effect.fnUntraced(function* (unit: UnitFindings) {
    const path = yield* Path.Path;
    const fixes = safeFixChecksOf(unit.findings);

    if (!Array.isReadonlyArrayNonEmpty(fixes)) {
      return leftUnit(unit);
    }

    const checks = Array.join(fixes, ', ');
    const name = path.relative(root, unit.file);

    const fixRun = yield* clangTidy.run({
      database,
      file: unit.file,
      fixes: Option.some(fixes),
      root,
    });

    if (fixRun.exitCode !== 0) {
      return yield* Effect.map(findingsOfUnit(clangTidy, root, database)(unit.file), refusedUnit(`clang-tidy refused to fix ${checks} in ${name}: it ended with exit code ${fixRun.exitCode}.`, fixRun));
    }

    return yield* Console.log(`fixed ${checks} through ${name}`).pipe(Effect.andThen(findingsOfUnit(clangTidy, root, database)(unit.file)), Effect.map(leftUnit));
  });
};

/**
 * Applies the fixes of the safely fixed checks to each analysed translation unit, one at a time, every unit to its end:
 * what is left of each unit's findings, a refused unit's included, and the units clang-tidy did not finish or refused
 * to fix.
 */
const fixPass = (clangTidy: FoundClangTidy, root: string, database: string) => {
  return Effect.fnUntraced(function* (analysed: readonly UnitFindings[]) {
    const [outcomes, unfinished] = yield* Effect.partition(analysed, fixedUnit(clangTidy, root, database), {
      concurrency: 1,
    });

    const refused = Array.getSomes(
      Array.map(outcomes, ({ refused: refusal }) => {
        return refusal;
      }),
    );

    const fixed: UnitsOutcome = {
      failed: Array.appendAll(unfinished, refused),
      units: Array.map(outcomes, ({ left }) => {
        return left;
      }),
    };

    return fixed;
  });
};

/**
 * What the message of the lint's failure adds where some findings are of checks whose fixes `--fix` applies.
 */
const fixHint = (findings: readonly LintFinding[]) => {
  const fixable = Array.filter(findings, isSafelyFixed);

  if (!Array.isReadonlyArrayNonEmpty(fixable)) {
    return '';
  }

  return `; \`npm run unreal:lint -- --fix\` fixes ${fixable.length} of them, whose checks' fixes only rewrite in place, then \`npm run fmt:source\` lays the fixed code out`;
};

/**
 * Prints every finding, each once, in the order of its place: the findings it printed.
 */
const printFindings = Effect.fnUntraced(function* (units: readonly UnitFindings[]) {
  const findings = sortedFindings(
    Array.flatMap(units, ({ findings: found }) => {
      return found;
    }),
  );

  yield* Effect.forEach(
    findings,
    (finding) => {
      return Console.log(printedFinding(finding));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return findings;
});

/**
 * The failure of a lint some of whose translation units failed: how many of all, what it found, and each unit's
 * failure as a person reads it.
 */
const unitsFailed = (failed: readonly UnitFailure[], total: number, findings: readonly LintFinding[]) => {
  const found = Array.isReadonlyArrayNonEmpty(findings) ? `, and found ${counted(findings.length, 'problem')}, listed above` : '';

  const reasons = Array.map(failed, (failure) => {
    return `- ${failure[CliError.userMessage]}`;
  });

  return LintUnitsFailed.make({
    files: Array.map(failed, ({ file }) => {
      return file;
    }),
    message: `clang-tidy did not finish or did not fix ${failed.length} of the ${counted(total, 'translation unit')} of Source/${found}:\n${Array.join(reasons, '\n')}`,
  });
};

/**
 * Prints every finding, each once, in the order of its place; then fails with `LintUnitsFailed` where a translation
 * unit failed, with `LintFindingsReported` where there is any finding, and prints that clang-tidy found nothing
 * otherwise.
 */
const reportUnits = Effect.fnUntraced(function* ({ failed, total, units }: LintOutcome, version: string) {
  const findings = yield* printFindings(units);

  if (Array.isReadonlyArrayNonEmpty(failed)) {
    return yield* unitsFailed(failed, total, findings);
  }

  if (!Array.isReadonlyArrayNonEmpty(findings)) {
    return yield* Console.log(`clang-tidy ${version} found nothing in the ${counted(total, 'translation unit')} of Source/`);
  }

  return yield* LintFindingsReported.make({
    count: findings.length,
    message: `clang-tidy ${version} found ${counted(findings.length, 'problem')} in the C++ of Source/, listed above${fixHint(findings)}.`,
  });
});

/**
 * Analyses the project's C++ with clang-tidy, in the checks of its `.clang-tidy`, over the compile database the build
 * tool writes, every translation unit to its end, and prints every finding; with `shouldFix`, applies the fixes of the
 * safely fixed checks first and prints what is left, and the findings of a unit whose fixes clang-tidy refused. Fails
 * with `LintUnitsFailed` where a unit failed or its fixes were refused, after printing the findings of the units it
 * finished, and with `LintFindingsReported` where anything is found.
 */
export const lintSources = Effect.fn('lintSources')(function* (shouldFix: boolean) {
  const { engine, stage } = yield* readyStage;
  const clangTidy = yield* ClangTidy;
  const found = yield* clangTidy.find;
  const { database, files } = yield* analysisUnits(engine, stage);

  const [analysed, failed] = yield* Effect.partition(files, findingsOfUnit(found, stage.root, database), {
    concurrency: LINT_CONCURRENCY,
  });

  if (!shouldFix) {
    return yield* reportUnits(
      {
        failed,
        total: files.length,
        units: analysed,
      },
      found.version,
    );
  }

  const fixed = yield* fixPass(found, stage.root, database)(analysed);

  return yield* reportUnits(
    {
      failed: Array.appendAll(failed, fixed.failed),
      total: files.length,
      units: fixed.units,
    },
    found.version,
  );
});
