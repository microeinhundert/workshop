import { Array, Console, Effect, Function, Option } from 'effect';
import { CliError } from 'effect/cli';

import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { analysisUnits } from '#src/shared/lib/analysis-database.ts';
import { filesToCheck, lookBack } from '#src/shared/lib/changed-units.ts';
import { readyStage } from '#src/shared/lib/stage-readiness.ts';
import { analyseUnits, type TidySetup, type UnitFailure, type UnitsOutcome } from '#src/shared/lib/unit-analysis.ts';
import { fixUnits } from '#src/shared/lib/unit-fixes.ts';
import { counted } from '#src/shared/model/counted.ts';
import { LintFindingsReported, LintUnitsFailed } from '#src/shared/model/lint-failures.ts';
import { type LintFinding, printedFinding, sortedFindings, type UnitFindings } from '#src/shared/model/lint-finding.ts';
import { isSafelyFixed } from '#src/shared/model/lint-fixes.ts';
import { failedScopeInWords, type LintScope, scopeInWords } from '#src/shared/model/lint-selection.ts';

/**
 * What a lint is asked for: to apply the fixes of the safely fixed checks first, and the commit since which to check
 * only what has changed, none for the whole of `Source/`.
 */
interface LintRequest {
  readonly shouldFix: boolean;
  readonly since: Option.Option<string>;
}

/**
 * The translation units of a lint as it ends, how many of the project's they are, and the commit it looked back to,
 * none where it checked them all.
 */
interface LintOutcome extends UnitsOutcome {
  readonly scope: LintScope;
  readonly since: Option.Option<string>;
}

/**
 * Analyses translation units and, with `shouldFix`, applies the fixes of the safely fixed checks to them: what it
 * found, or what is left, and the units clang-tidy did not finish or refused to fix.
 */
const lintFiles = (setup: TidySetup) => {
  return Effect.fnUntraced(function* (files: readonly string[], shouldFix: boolean) {
    const analysed = yield* analyseUnits(setup, files);

    if (!shouldFix) {
      return analysed;
    }

    const fixed = yield* fixUnits(setup, analysed.units);

    const left: UnitsOutcome = {
      failed: Array.appendAll(analysed.failed, fixed.failed),
      units: fixed.units,
    };

    return left;
  });
};

/**
 * What the message of the lint's failure adds where some findings are of checks whose fixes `--fix` applies, to the
 * units the lint checked.
 */
const fixHint = (findings: readonly LintFinding[], since: Option.Option<string>) => {
  const fixable = Array.filter(findings, isSafelyFixed);

  if (!Array.isReadonlyArrayNonEmpty(fixable)) {
    return '';
  }

  const flags = Option.match(since, {
    onNone: Function.constant('--fix'),
    onSome: (base) => {
      return `--fix --since ${base}`;
    },
  });

  return `; \`npm run unreal:lint -- ${flags}\` fixes ${fixable.length} of them, whose checks' fixes only rewrite in place, then \`npm run fmt:source\` lays the fixed code out`;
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
 * The failure of a lint some of whose translation units failed: how many of those it checked, what it found, and each
 * unit's failure as a person reads it.
 */
const unitsFailed = (failed: readonly UnitFailure[], scope: LintScope, findings: readonly LintFinding[]) => {
  const found = Array.isReadonlyArrayNonEmpty(findings) ? `, and found ${counted(findings.length, 'problem')}, listed above` : '';

  const reasons = Array.map(failed, (failure) => {
    return `- ${failure[CliError.userMessage]}`;
  });

  return LintUnitsFailed.make({
    files: Array.map(failed, ({ file }) => {
      return file;
    }),
    message: `clang-tidy did not finish or did not fix ${failed.length} of ${failedScopeInWords(scope)}${found}:\n${Array.join(reasons, '\n')}`,
  });
};

/**
 * Prints every finding, each once, in the order of its place; then fails with `LintUnitsFailed` where a translation
 * unit failed, with `LintFindingsReported` where there is any finding, and prints that clang-tidy found nothing
 * otherwise.
 */
const reportUnits = Effect.fnUntraced(function* ({ failed, scope, since, units }: LintOutcome, version: string) {
  const findings = yield* printFindings(units);

  if (Array.isReadonlyArrayNonEmpty(failed)) {
    return yield* unitsFailed(failed, scope, findings);
  }

  if (!Array.isReadonlyArrayNonEmpty(findings)) {
    return yield* Console.log(`clang-tidy ${version} found nothing in ${scopeInWords(scope)}`);
  }

  const where = scope.checked === scope.total ? 'the C++ of Source/' : scopeInWords(scope);

  return yield* LintFindingsReported.make({
    count: findings.length,
    message: `clang-tidy ${version} found ${counted(findings.length, 'problem')} in ${where}, listed above${fixHint(findings, since)}.`,
  });
});

/**
 * Analyses the project's C++ with clang-tidy, in the checks of its `.clang-tidy`, over the compile database the build
 * tool writes, every translation unit to its end, and prints every finding; with `since`, only the units a change since
 * that commit reaches (`filesToCheck`), and none where it reaches none; with `shouldFix`, applies the fixes of the
 * safely fixed checks first and prints what is left, and the findings of a unit whose fixes clang-tidy refused. Fails
 * with `LintUnitsFailed` where a unit failed or its fixes were refused, after printing the findings of the units it
 * finished, with `LintFindingsReported` where anything is found, and with `SourceGitUnanswered` where git cannot tell
 * what has changed: before the build tool starts where it knows no such commit.
 */
export const lintSources = Effect.fn('lintSources')(function* ({ shouldFix, since }: LintRequest) {
  const { engine, stage } = yield* readyStage;

  const clangTidy = yield* Effect.flatMap(ClangTidy, ({ find }) => {
    return find;
  });

  const lookedBack = yield* lookBack(stage.root, since);
  const { database, units } = yield* analysisUnits(engine, stage);
  const files = yield* filesToCheck(stage.root, units, lookedBack);

  if (Array.isReadonlyArrayEmpty(files)) {
    return;
  }

  const setup: TidySetup = {
    clangTidy,
    database,
    engine,
    stage,
  };

  const linted = yield* lintFiles(setup)(files, shouldFix);

  return yield* reportUnits(
    {
      ...linted,
      scope: {
        checked: files.length,
        total: units.length,
      },
      since,
    },
    clangTidy.version,
  );
});
