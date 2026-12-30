import { Array, Effect, Option, Path } from 'effect';

import type { FoundClangTidy } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { ClangTidyFailed, type ClangTidyTimedOut } from '#src/features/source-lint/model/lint-failures.ts';
import { findingsIn, isCompileError, outputTail, type UnitFindings } from '#src/features/source-lint/model/lint-finding.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * How many translation units clang-tidy analyses at once: one per performance core of the M2 Max. A lint of the stage
 * then takes about 20 seconds to start and 2.0 to 2.6 seconds a unit on a quiet Mac.
 */
const LINT_CONCURRENCY = 8;

/**
 * What every run of clang-tidy in a lint shares: clang-tidy itself, the folder of the
 * compile database it reads, and the engine and the project the translation units are of.
 */
export interface TidySetup {
  readonly clangTidy: FoundClangTidy;
  readonly database: string;
  readonly engine: UnrealEngine;
  readonly stage: ProjectLayout;
}

/**
 * Why clang-tidy has no verdict on a translation unit.
 */
export type UnitFailure = ClangTidyFailed | ClangTidyTimedOut;

/**
 * Translation units after a pass of clang-tidy: what it found in those it
 * had a verdict on, and why it had none on (or refused to fix) the others.
 */
export interface UnitsOutcome {
  readonly failed: readonly UnitFailure[];
  readonly units: readonly UnitFindings[];
}

/**
 * Analyses one translation unit with clang-tidy: what it found in the project's C++. A compile
 * error there is a finding of its own; where clang-tidy ends with another code than 0 and none of
 * the findings is one, it fails with `ClangTidyFailed`, naming the file relative to the project,
 * whatever else it found: a crash, or a compile error it places in an engine header (a template
 * instantiated for a type the unit has only declared), leaves the rest of the unit unread.
 */
const analyseUnit = ({ clangTidy, database, stage: { root } }: TidySetup) => {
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
 * Analyses translation units, as many at once as {@link LINT_CONCURRENCY} says,
 * every one to its end: what clang-tidy found, and the units it did not finish.
 */
export const analyseUnits = Effect.fn('analyseUnits')(function* (setup: TidySetup, files: readonly string[]) {
  const [units, failed] = yield* Effect.partition(files, analyseUnit(setup), {
    concurrency: LINT_CONCURRENCY,
  });

  const analysed: UnitsOutcome = {
    failed,
    units,
  };

  return analysed;
});
