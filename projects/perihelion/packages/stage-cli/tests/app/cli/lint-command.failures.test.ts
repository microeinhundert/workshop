import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Effect, Function, Ref, String } from 'effect';

import { ClangTidy } from '#src/features/source-lint/api/clang-tidy.ts';
import type { TidyRequest } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { ClangTidyTimedOut, ClangTidyUnusable, LintFindingsReported, LintUnitsFailed } from '#src/features/source-lint/model/lint-failures.ts';
import { answering, projectOf, runLint, type StandInFinding } from '#tests/helpers/lint-runs.ts';
import { MISSING_CLANG_TIDY, printingTidy, scriptedClangTidy } from '#tests/helpers/stand-in-clang-tidy.ts';
import { CUES, LASERS } from '#tests/helpers/stand-in-compile-database.ts';

/**
 * A finding of a safely fixed check in {@link CUES}.
 */
const NULLPTR_FINDING: StandInFinding = {
  check: 'modernize-use-nullptr',
  message: 'use nullptr',
  place: `${CUES}:20:3`,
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
 * A stand-in clang-tidy that finds nothing, and runs out of time on {@link CUES} as often as given before it finishes
 * it: with the sources it tried, in the order of their runs.
 */
const slowClangTidy = Effect.fnUntraced(function* (timeOuts: number) {
  const tried = yield* Ref.make<readonly string[]>([]);

  /**
   * Records the source of a run, and finishes it unless it is still to run out of time.
   */
  const run = Effect.fnUntraced(function* ({ file }: TidyRequest) {
    const source = String.slice(file, projectOf(file).length + 1);
    const runs = yield* Ref.updateAndGet(tried, Array.append(source));

    const count = Array.countBy(runs, (earlier) => {
      return earlier === source;
    });

    if (source === CUES && count <= timeOuts) {
      return yield* ClangTidyTimedOut.make({
        file,
        message: `clang-tidy did not finish ${source}.`,
      });
    }

    return printingTidy('');
  });

  return {
    clangTidy: ClangTidy.of({
      find: Effect.succeed({
        run,
        version: formatter.version,
      }),
    }),
    tried,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command failures', (it) => {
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

  it.effect('tries a unit that ran out of time once more after the others, and passes where it then finishes', () => {
    return Effect.gen(function* () {
      const { clangTidy, tried } = yield* slowClangTidy(1);
      const { printed, result } = yield* runLint([], clangTidy);
      const sources = yield* Ref.get(tried);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(sources, [CUES, LASERS, CUES]);
      assert.deepStrictEqual(printed, ['1 translation unit ran out of time, as on a busy machine: trying once more, now that the others are done', `clang-tidy ${formatter.version} found nothing in the 2 translation units of Source/`]);
    });
  });

  it.effect('fails with LintUnitsFailed, not with a finding, where a unit runs out of time again', () => {
    return Effect.gen(function* () {
      const { clangTidy, tried } = yield* slowClangTidy(2);
      const { project, result } = yield* runLint([], clangTidy);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const sources = yield* Ref.get(tried);

      deepStrictEqual(
        failure,
        LintUnitsFailed.make({
          files: [`${project}/${CUES}`],
          message: `clang-tidy did not finish or did not fix 1 of the 2 translation units of Source/:\n- clang-tidy did not finish ${CUES}.`,
        }),
      );
      assert.deepStrictEqual(sources, [CUES, LASERS, CUES]);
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
