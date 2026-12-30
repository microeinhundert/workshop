import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Effect, Function, Option, Ref, String } from 'effect';

import type { TidyRequest } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { ClangTidyUnusable, LintFindingsReported, LintUnitsFailed } from '#src/features/source-lint/model/lint-failures.ts';
import { answering, listing, projectOf, runLint, type StandInFinding } from '#tests/helpers/lint-runs.ts';
import { CUES, LASERS, MISSING_CLANG_TIDY, SCORE_HEADER, scriptedClangTidy } from '#tests/helpers/stand-in-clang-tidy.ts';

/**
 * A finding of a safely fixed check in {@link CUES}.
 */
const NULLPTR_FINDING: StandInFinding = {
  check: 'modernize-use-nullptr',
  message: 'use nullptr',
  place: `${CUES}:20:3`,
};

/**
 * A finding of a safely fixed check in {@link LASERS}.
 */
const LASERS_NULLPTR_FINDING: StandInFinding = {
  check: 'modernize-use-nullptr',
  message: 'use nullptr',
  place: `${LASERS}:9:12`,
};

/**
 * A finding in {@link LASERS}.
 */
const LASERS_FINDING: StandInFinding = {
  check: 'misc-use-internal-linkage',
  message: "function 'Sweep' can be made static or moved into an anonymous namespace",
  place: `${LASERS}:3:7`,
};

/**
 * A finding of a safely fixed check in a header {@link CUES} and {@link LASERS} both include.
 */
const SHARED_HEADER_FINDING: StandInFinding = {
  check: 'modernize-use-nullptr',
  message: 'use nullptr',
  place: `${SCORE_HEADER}:12:20`,
};

/**
 * The compile error of {@link CUES} where it does not compile.
 */
const CUES_ERROR: StandInFinding = {
  check: 'clang-diagnostic-error',
  message: "'Missing.h' file not found",
  place: `${CUES}:4:10`,
};

/**
 * The compile error clang-tidy places in a template of an engine
 * header where a unit instantiates it for a type it has only declared.
 */
const ENGINE_HEADER_ERROR = "Runtime/CoreUObject/Public/UObject/UObjectGlobals.h:2183:31: error: incomplete type 'UTexture' named in nested name specifier [clang-diagnostic-error]";

/**
 * What clang-tidy prints where it refuses to apply fixes to a unit that does not compile.
 */
const REFUSAL = 'Found compiler errors, but -fix-errors was not specified.\nFixes have NOT been applied.\n';

/**
 * How a failure lists {@link CUES} where clang-tidy refused its fixes with {@link REFUSAL}.
 */
const CUES_REFUSED = `- clang-tidy refused to fix modernize-use-nullptr in ${CUES}: it ended with exit code 1. The last lines clang-tidy printed:\nFound compiler errors, but -fix-errors was not specified.\nFixes have NOT been applied.`;

/**
 * The files, relative to the project, of the runs that applied fixes.
 */
const fixedFilesOf = (requests: readonly TidyRequest[]) => {
  return Array.flatMap(requests, ({ file, fixes }) => {
    return Option.toArray(
      Option.map(fixes, () => {
        return String.slice(file, projectOf(file).length + 1);
      }),
    );
  });
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command failures', (it) => {
  it.effect("with --fix fails with LintUnitsFailed, quoting clang-tidy, where it refuses a unit's fixes, and prints the unit's findings without claiming it fixed them", () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy((request, isFixed) => {
        if (Option.isSome(request.fixes)) {
          return {
            exitCode: 1,
            output: REFUSAL,
          };
        }

        return answering(Function.constant([NULLPTR_FINDING]))(request, isFixed);
      });

      const { printed, project, result } = yield* runLint(['--fix'], clangTidy, {
        writeDatabase: listing([CUES]),
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        LintUnitsFailed.make({
          files: [`${project}/${CUES}`],
          message: `clang-tidy did not finish or did not fix 1 of the 1 translation unit of Source/, and found 1 problem, listed above:\n${CUES_REFUSED}`,
        }),
      );
      assert.deepStrictEqual(printed, [`${CUES}:20:3 modernize-use-nullptr use nullptr`]);
    });
  });

  it.effect('with --fix goes on to the next unit after one whose fixes clang-tidy refuses, fixes it, and prints both units', () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* scriptedClangTidy((request, isFixed) => {
        if (Option.isSome(request.fixes) && String.endsWith(request.file, CUES)) {
          return {
            exitCode: 1,
            output: REFUSAL,
          };
        }

        return answering((source) => {
          if (source === CUES) {
            return [NULLPTR_FINDING];
          }

          if (isFixed) {
            return [];
          }

          return [LASERS_NULLPTR_FINDING];
        })(request, isFixed);
      });

      const { printed, project, result } = yield* runLint(['--fix'], clangTidy);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const asked = yield* Ref.get(requests);

      deepStrictEqual(
        failure,
        LintUnitsFailed.make({
          files: [`${project}/${CUES}`],
          message: `clang-tidy did not finish or did not fix 1 of the 2 translation units of Source/, and found 1 problem, listed above:\n${CUES_REFUSED}`,
        }),
      );
      assert.deepStrictEqual(fixedFilesOf(asked), [CUES, LASERS]);
      assert.deepStrictEqual(printed, [`fixed modernize-use-nullptr through ${LASERS}`, `${CUES}:20:3 modernize-use-nullptr use nullptr`]);
    });
  });

  it.effect("with --fix analyses a unit whose fixes clang-tidy refuses again, so a finding in a header another unit's fixes fixed is not printed", () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy((request, isFixed, earlier) => {
        if (Option.isSome(request.fixes) && String.endsWith(request.file, CUES)) {
          return {
            exitCode: 1,
            output: REFUSAL,
          };
        }

        const header = Array.contains(fixedFilesOf(earlier), LASERS) ? [] : [SHARED_HEADER_FINDING];

        return answering((source) => {
          if (source === CUES) {
            return [...header, CUES_ERROR];
          }

          return header;
        })(request, isFixed);
      });

      const { printed, project, result } = yield* runLint(['--fix'], clangTidy, {
        writeDatabase: listing([CUES, LASERS]),
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        LintUnitsFailed.make({
          files: [`${project}/${CUES}`],
          message: `clang-tidy did not finish or did not fix 1 of the 2 translation units of Source/, and found 1 problem, listed above:\n${CUES_REFUSED}`,
        }),
      );
      assert.deepStrictEqual(printed, [`fixed modernize-use-nullptr through ${LASERS}`, `${CUES}:4:10 clang-diagnostic-error 'Missing.h' file not found`]);
    });
  });

  it.effect('with --fix reports a unit whose fixes clang-tidy refuses and whose analysis after them fails once, as unfinished, quoting the analysis', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy((request, isFixed, earlier) => {
        if (Option.isSome(request.fixes)) {
          return {
            exitCode: 1,
            output: REFUSAL,
          };
        }

        if (Array.isReadonlyArrayNonEmpty(fixedFilesOf(earlier))) {
          return {
            exitCode: 1,
            output: 'error: unable to handle compilation, expected exactly one compiler job [clang-diagnostic-error]\n',
          };
        }

        return answering(Function.constant([NULLPTR_FINDING]))(request, isFixed);
      });

      const { printed, project, result } = yield* runLint(['--fix'], clangTidy, {
        writeDatabase: listing([CUES]),
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        LintUnitsFailed.make({
          files: [`${project}/${CUES}`],
          message: `clang-tidy did not finish or did not fix 1 of the 1 translation unit of Source/:\n- clang-tidy ended with exit code 1 on ${CUES}, with no compile error among its findings. The last lines clang-tidy printed:\nerror: unable to handle compilation, expected exactly one compiler job [clang-diagnostic-error]`,
        }),
      );
      assert.deepStrictEqual(printed, []);
    });
  });

  it.effect("analyses every unit where one fails, prints the others' findings, then fails with LintUnitsFailed, naming the unit in the project and quoting clang-tidy", () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* scriptedClangTidy((request, isFixed) => {
        if (String.endsWith(request.file, CUES)) {
          return {
            exitCode: 1,
            output: 'error: no input files [clang-diagnostic-error]\n',
          };
        }

        return answering(Function.constant([LASERS_FINDING]))(request, isFixed);
      });

      const { printed, project, result } = yield* runLint([], clangTidy);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const asked = yield* Ref.get(requests);

      deepStrictEqual(
        failure,
        LintUnitsFailed.make({
          files: [`${project}/${CUES}`],
          message: `clang-tidy did not finish or did not fix 1 of the 2 translation units of Source/, and found 1 problem, listed above:\n- clang-tidy ended with exit code 1 on ${CUES}, with no compile error among its findings. The last lines clang-tidy printed:\nerror: no input files [clang-diagnostic-error]`,
        }),
      );
      assert.lengthOf(asked, 2);
      assert.deepStrictEqual(printed, [`${LASERS}:3:7 misc-use-internal-linkage function 'Sweep' can be made static or moved into an anonymous namespace`]);
    });
  });

  it.effect("reports a compile error in the project's C++ as a finding, not as an unfinished unit, though clang-tidy ends with another code than 0", () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy((request, isFixed) => {
        return {
          ...answering(Function.constant([CUES_ERROR]))(request, isFixed),
          exitCode: 1,
        };
      });

      const { printed, result } = yield* runLint([], clangTidy);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        LintFindingsReported.make({
          count: 1,
          message: `clang-tidy ${formatter.version} found 1 problem in the C++ of Source/, listed above.`,
        }),
      );
      assert.deepStrictEqual(printed, [`${CUES}:4:10 clang-diagnostic-error 'Missing.h' file not found`]);
    });
  });

  it.effect('fails with LintUnitsFailed, quoting clang-tidy, where a unit with findings of its own stops at a compile error in an engine header, which the findings leave out', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy((request, isFixed) => {
        if (String.endsWith(request.file, CUES)) {
          return {
            exitCode: 1,
            output: `${answering(Function.constant([NULLPTR_FINDING]))(request, isFixed).output}${ENGINE_HEADER_ERROR}\n`,
          };
        }

        return answering(Function.constant([LASERS_FINDING]))(request, isFixed);
      });

      const { project, result } = yield* runLint([], clangTidy);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        LintUnitsFailed.make({
          files: [`${project}/${CUES}`],
          message: `clang-tidy did not finish or did not fix 1 of the 2 translation units of Source/, and found 1 problem, listed above:\n- clang-tidy ended with exit code 1 on ${CUES}, with no compile error among its findings. The last lines clang-tidy printed:\n${project}/${CUES}:20:3: warning: use nullptr [modernize-use-nullptr]\n${ENGINE_HEADER_ERROR}`,
        }),
      );
    });
  });

  it.effect('fails with ClangTidyUnusable before the build tool runs where clang-tidy is not installed', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runLint([], MISSING_CLANG_TIDY);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ClangTidyUnusable.make({
          message: 'The stand-in clang-tidy is not installed.',
        }),
      );
      assert.isFalse(Array.some(lines, String.includes('Build.sh')));
    });
  });
});
