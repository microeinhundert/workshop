import { Array, Console, Effect, Option, Path } from 'effect';
import { CliError } from 'effect/cli';

import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { analysisUnits } from '#src/shared/lib/analysis-database.ts';
import { readyStage } from '#src/shared/lib/stage-readiness.ts';
import type { FoundClangTidy } from '#src/shared/model/clang-tidy-port.ts';
import { ClangTidyFailed, type ClangTidyTimedOut, LintFindingsReported, LintUnitsFailed } from '#src/shared/model/lint-failures.ts';
import { findingsIn, type LintFinding, outputTail, printedFinding, sortedFindings } from '#src/shared/model/lint-finding.ts';
import { isSafelyFixed, safeFixChecksOf } from '#src/shared/model/lint-fixes.ts';

/**
 * How many translation units clang-tidy analyses at once: one per performance core of the M2 Max, which analyses the
 * stage's hundred-odd units in about three minutes so.
 */
export const LINT_CONCURRENCY = 8;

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
 * Analyses one translation unit with clang-tidy, reading the compile database in the given folder: what it found in
 * the project's C++. Fails with `ClangTidyFailed` where clang-tidy ends with another code than 0 and reports nothing
 * (a compile error is a finding of its own, `clang-diagnostic-error`).
 */
const findingsOfUnit = (clangTidy: FoundClangTidy, root: string, database: string) => {
  return Effect.fnUntraced(function* (file: string) {
    const run = yield* clangTidy.run({
      database,
      file,
      fixes: Option.none(),
      root,
    });

    const findings = findingsIn(run.output, root);

    if (run.exitCode !== 0 && !Array.isReadonlyArrayNonEmpty(findings)) {
      return yield* ClangTidyFailed.make({
        file,
        message: `clang-tidy ended with exit code ${run.exitCode} on ${file} without reporting a finding.`,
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
 * left. A unit with no such finding is left as it is. Fails with `ClangTidyFailed`, quoting clang-tidy, where it
 * refuses the fixes: it ends with another code than 0 for a unit that does not compile, and applies none.
 */
const fixedUnit = (clangTidy: FoundClangTidy, root: string, database: string) => {
  return Effect.fnUntraced(function* (unit: UnitFindings) {
    const path = yield* Path.Path;
    const fixes = safeFixChecksOf(unit.findings);

    if (!Array.isReadonlyArrayNonEmpty(fixes)) {
      return unit;
    }

    const checks = Array.join(fixes, ', ');

    const fixRun = yield* clangTidy.run({
      database,
      file: unit.file,
      fixes: Option.some(fixes),
      root,
    });

    if (fixRun.exitCode !== 0) {
      return yield* ClangTidyFailed.make({
        file: unit.file,
        message: `clang-tidy refused to fix ${checks} in ${path.relative(root, unit.file)}: it ended with exit code ${fixRun.exitCode}.`,
        output: outputTail(fixRun.output),
      });
    }

    yield* Console.log(`fixed ${checks} through ${path.relative(root, unit.file)}`);

    return yield* findingsOfUnit(clangTidy, root, database)(unit.file);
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
 * The failure of a lint some of whose translation units failed: how many of all, what it found in the others, and each
 * unit's failure as a person reads it.
 */
const unitsFailed = (failed: readonly UnitFailure[], total: number, findings: readonly LintFinding[]) => {
  const found = Array.isReadonlyArrayNonEmpty(findings) ? `, and found ${findings.length} problems in the others, listed above` : '';

  const reasons = Array.map(failed, (failure) => {
    return `- ${failure[CliError.userMessage]}`;
  });

  return LintUnitsFailed.make({
    files: Array.map(failed, ({ file }) => {
      return file;
    }),
    message: `clang-tidy did not finish ${failed.length} of the ${total} translation units of Source/${found}:\n${Array.join(reasons, '\n')}`,
  });
};

/**
 * Prints every finding, each once, in the order of its place; then fails with `LintUnitsFailed` where a translation
 * unit failed, with `LintFindingsReported` where there is any finding, and prints that clang-tidy found nothing
 * otherwise.
 */
const reportUnits = Effect.fnUntraced(function* (units: readonly UnitFindings[], failed: readonly UnitFailure[], version: string) {
  const findings = yield* printFindings(units);

  if (Array.isReadonlyArrayNonEmpty(failed)) {
    return yield* unitsFailed(failed, units.length + failed.length, findings);
  }

  if (!Array.isReadonlyArrayNonEmpty(findings)) {
    return yield* Console.log(`clang-tidy ${version} found nothing in the ${units.length} translation units of Source/`);
  }

  return yield* LintFindingsReported.make({
    count: findings.length,
    message: `clang-tidy ${version} found ${findings.length} problems in the C++ of Source/, listed above${fixHint(findings)}.`,
  });
});

/**
 * Analyses the project's C++ with clang-tidy, in the checks of its `.clang-tidy`, over the compile database the build
 * tool writes, every translation unit to its end, and prints every finding; with `shouldFix`, applies the fixes of the
 * safely fixed checks first and prints what is left. Fails with `LintUnitsFailed` where a unit failed, after printing
 * the others' findings, and with `LintFindingsReported` where anything is found.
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
    return yield* reportUnits(analysed, failed, found.version);
  }

  const [left, unfixed] = yield* Effect.partition(analysed, fixedUnit(found, stage.root, database), {
    concurrency: 1,
  });

  return yield* reportUnits(left, Array.appendAll(failed, unfixed), found.version);
});
