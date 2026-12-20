import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, HANGING, writeFiles } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Function, Option, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { COMPILE_DATABASE_DEADLINE } from '#src/shared/lib/analysis-database.ts';
import { CUES, LASERS, LINT_FOLDER, MISSING_CLANG_TIDY, scriptedClangTidy } from '#tests/helpers/lint-fixtures.ts';
import { answering, BOTH_SOURCES, findingNothing, listing, runLint, type StandInFinding } from '#tests/helpers/lint-runs.ts';
import { passingTools } from '#tests/helpers/stage-fixtures.ts';

/**
 * How the stand-in processes answer where the build tool never ends: every other program passes.
 */
const hangingBuildTool = (line: string) => {
  if (String.includes(line, 'Build.sh')) {
    return HANGING;
  }

  return passingTools();
};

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

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command failures', (it) => {
  it.effect("with --fix fails with LintUnitsFailed, quoting clang-tidy, where it refuses a unit's fixes, and does not claim it fixed them", () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy((request, isFixed) => {
        if (Option.isSome(request.fixes)) {
          return {
            exitCode: 1,
            output: 'Found compiler errors, but -fix-errors was not specified.\nFixes have NOT been applied.\n',
          };
        }

        return answering(Function.constant([NULLPTR_FINDING]))(request, isFixed);
      });

      const { printed, result } = yield* runLint(['--fix'], clangTidy, {
        writeDatabase: listing([CUES]),
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'LintUnitsFailed');
      assert.include(failure.message, `clang-tidy refused to fix modernize-use-nullptr in ${CUES}`);
      assert.include(failure.message, 'Fixes have NOT been applied.');
      assert.deepStrictEqual(printed, []);
    });
  });

  it.effect("analyses every unit where one fails, prints the others' findings, then fails with LintUnitsFailed, naming the unit and quoting clang-tidy", () => {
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

      assert.strictEqual(failure._tag, 'LintUnitsFailed');
      assert.include(failure.message, `did not finish 1 of the 2 translation units`);
      assert.include(failure.message, `clang-tidy ended with exit code 1 on ${project}/${CUES}`);
      assert.include(failure.message, 'error: no input files');
      assert.lengthOf(asked, 2);
      assert.deepStrictEqual(printed, [`${LASERS}:3:7 misc-use-internal-linkage function 'Sweep' can be made static or moved into an anonymous namespace`]);
    });
  });

  it.effect('stops the build tool once it has not written the compile database by its deadline, and fails with EngineRunTimedOut before clang-tidy runs', () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* scriptedClangTidy(findingNothing);

      const fiber = yield* forkUntilSleeping(
        runLint([], clangTidy, {
          processes: hangingBuildTool,
        }),
        COMPILE_DATABASE_DEADLINE,
      );

      yield* TestClock.adjust(COMPILE_DATABASE_DEADLINE);

      const { result } = yield* Fiber.join(fiber);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'EngineRunTimedOut');
      assert.include(failure.message, Duration.format(COMPILE_DATABASE_DEADLINE));
      const asked = yield* Ref.get(requests);

      assert.deepStrictEqual(asked, []);
    });
  });

  it.effect('fails with CompileDatabaseUnreadable, naming the response file, where one a command names is missing', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(findingNothing);

      const { project, result } = yield* runLint([], clangTidy, {
        writeDatabase: (folder: string) => {
          return writeFiles(folder, {
            [`${LINT_FOLDER}/compile_commands.json`]: [
              {
                command: '"/usr/bin/clang++" @"Cues.cpp.o.rsp"',
                directory: `${folder}/${LINT_FOLDER}`,
                file: `${folder}/${CUES}`,
              },
            ],
          });
        },
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'CompileDatabaseUnreadable');
      assert.include(failure.message, `${project}/${LINT_FOLDER}/Cues.cpp.o.rsp`);
    });
  });

  it.effect("fails with AnalysisDatabaseUnwritable, naming the folder, where the analysis's compile database cannot be written", () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(findingNothing);

      const { project, result } = yield* runLint([], clangTidy, {
        writeDatabase: (folder: string) => {
          return Effect.andThen(
            BOTH_SOURCES(folder),
            writeFiles(folder, {
              [`${LINT_FOLDER}/Analysis`]: 'a file where the folder goes',
            }),
          );
        },
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'AnalysisDatabaseUnwritable');
      assert.include(failure.message, `${project}/${LINT_FOLDER}/Analysis`);
    });
  });

  it.effect("fails with CompileDatabaseUnreadable where the compile database holds none of the project's translation units", () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(findingNothing);

      const { result } = yield* runLint([], clangTidy, {
        writeDatabase: listing([]),
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'CompileDatabaseUnreadable');
    });
  });

  it.effect('fails with CompileDatabaseUnreadable, naming the file, where the build tool left a compile database that is not one', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(findingNothing);

      const { project, result } = yield* runLint([], clangTidy, {
        writeDatabase: (folder: string) => {
          return writeFiles(folder, {
            [`${LINT_FOLDER}/compile_commands.json`]: '{"file": "Cues.cpp"}',
          });
        },
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'CompileDatabaseUnreadable');
      assert.include(failure.message, `${project}/${LINT_FOLDER}/compile_commands.json cannot be read`);
    });
  });

  it.effect('fails with ClangTidyUnusable before the build tool runs where clang-tidy is not installed', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runLint([], MISSING_CLANG_TIDY);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyUnusable');
      assert.isFalse(Array.some(lines, String.includes('Build.sh')));
    });
  });
});
