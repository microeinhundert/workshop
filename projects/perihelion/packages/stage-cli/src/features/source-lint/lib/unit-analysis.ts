import { Array, Console, Effect, Option, Path, Predicate } from 'effect';

import type { FoundClangTidy } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { ClangTidyFailed, type ClangTidyTimedOut } from '#src/features/source-lint/model/lint-failures.ts';
import { findingsIn, isCompileError, outputTail, type UnitFindings } from '#src/features/source-lint/model/lint-finding.ts';
import { unitsAtOnce } from '#src/features/source-lint/model/units-at-once.ts';
import { HostCapacity } from '#src/shared/api/host-capacity.ts';
import { counted } from '#src/shared/model/counted.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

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
 * Analyses translation units, as many at once as the machine holds, every one to its end.
 */
const analyseEach = Effect.fnUntraced(function* (setup: TidySetup, files: readonly string[]) {
  const hostCapacity = yield* HostCapacity;

  const [units, failed] = yield* Effect.partition(files, analyseUnit(setup), {
    concurrency: unitsAtOnce(hostCapacity),
  });

  const analysed: UnitsOutcome = {
    failed,
    units,
  };

  return analysed;
});

/**
 * Whether clang-tidy ran out of time on a translation unit, and so may finish it in another run.
 */
const isTimedOut = (failure: UnitFailure): failure is ClangTidyTimedOut => {
  return Predicate.isTagged(failure, 'ClangTidyTimedOut');
};

/**
 * Analyses translation units: what clang-tidy found, and the units it did not finish. One it
 * ran out of time on is tried once more after the others, since a machine that other work keeps
 * busy stops units that are nothing but slow, and the whole lint would have to run again for them.
 */
export const analyseUnits = Effect.fn('analyseUnits')(function* (setup: TidySetup, files: readonly string[]) {
  const first = yield* analyseEach(setup, files);
  const slow = Array.filter(first.failed, isTimedOut);

  if (Array.isReadonlyArrayEmpty(slow)) {
    return first;
  }

  yield* Console.log(`${counted(slow.length, 'translation unit')} ran out of time, as on a busy machine: trying once more, now that the others are done`);

  const again = yield* analyseEach(
    setup,
    Array.map(slow, ({ file }) => {
      return file;
    }),
  );

  const analysed: UnitsOutcome = {
    failed: Array.appendAll(Array.filter(first.failed, Predicate.not(isTimedOut)), again.failed),
    units: Array.appendAll(first.units, again.units),
  };

  return analysed;
});
