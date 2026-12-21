import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { mistypedAt } from '@microeinhundert/perihelion-remote-control/testing';
import { forkUntilSleeping, HANGING, writeFiles } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Function, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { CompileDatabase } from '#src/shared/model/compile-database.ts';
import { AnalysisDatabaseUnwritable, CompileDatabaseUnreadable } from '#src/shared/model/lint-failures.ts';
import { EngineRunTimedOut } from '#src/shared/model/stage-failures.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { CUES, LINT_FOLDER, scriptedClangTidy } from '#tests/helpers/lint-fixtures.ts';
import { BOTH_SOURCES, findingNothing, listing, runLint } from '#tests/helpers/lint-runs.ts';
import { passingTools } from '#tests/helpers/stage-fixtures.ts';

/**
 * How long the lint gives the build tool to write the compile database, as the stage's README says.
 */
const COMPILE_DATABASE_DEADLINE = Duration.minutes(30);

/**
 * The compile database the build tool writes, relative to the project.
 */
const DATABASE = `${LINT_FOLDER}/compile_commands.json`;

/**
 * The folder of the analysis's compile database, relative to the project.
 */
const ANALYSIS = `${LINT_FOLDER}/Analysis`;

/**
 * How the stand-in processes answer where the build tool never ends: every other program passes.
 */
const hangingBuildTool = (line: string) => {
  if (String.includes(line, 'Build.sh')) {
    return HANGING;
  }

  return passingTools();
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command, compile database failures', (it) => {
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

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunTimedOut.make({
            message: `The compile database had not finished after ${Duration.format(COMPILE_DATABASE_DEADLINE)}, and was stopped.`,
          }),
        ),
      );

      const asked = yield* Ref.get(requests);

      assert.deepStrictEqual(asked, []);
    });
  });

  it.effect('fails with CompileDatabaseUnreadable, naming the file, where the build tool wrote no compile database', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(findingNothing);

      const { project, result } = yield* runLint([], clangTidy, {
        writeDatabase: Function.constant(Effect.void),
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          CompileDatabaseUnreadable.make({
            message: `The compile database ${project}/${DATABASE} cannot be read: NotFound: FileSystem.readFile (${project}/${DATABASE})`,
          }),
        ),
      );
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

      deepStrictEqual(
        failure,
        asPrinted(
          CompileDatabaseUnreadable.make({
            message: `The response file ${project}/${LINT_FOLDER}/Cues.cpp.o.rsp, which the compile database names, cannot be read: NotFound: FileSystem.readFile (${project}/${LINT_FOLDER}/Cues.cpp.o.rsp)`,
          }),
        ),
      );
    });
  });

  it.effect("fails with AnalysisDatabaseUnwritable, naming the folder, where the analysis's folder cannot be made", () => {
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

      // Node gives EEXIST for a folder made where a file stands, which Effect names AlreadyExists.
      deepStrictEqual(
        failure,
        asPrinted(
          AnalysisDatabaseUnwritable.make({
            message: `The analysis's compile database cannot be written into ${project}/${ANALYSIS}: AlreadyExists: FileSystem.makeDirectory (${project}/${ANALYSIS})`,
          }),
        ),
      );
    });
  });

  it.effect("fails with AnalysisDatabaseUnwritable, naming the folder, where the analysis's compile database cannot be written into it", () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* scriptedClangTidy(findingNothing);

      const { project, result } = yield* runLint([], clangTidy, {
        writeDatabase: (folder: string) => {
          return Effect.andThen(
            BOTH_SOURCES(folder),
            writeFiles(folder, {
              [`${LINT_FOLDER}/Analysis/compile_commands.json/a folder where the file goes`]: '',
            }),
          );
        },
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const asked = yield* Ref.get(requests);

      // Node gives EISDIR for a file written where a folder stands, which Effect names BadResource.
      deepStrictEqual(
        failure,
        asPrinted(
          AnalysisDatabaseUnwritable.make({
            message: `The analysis's compile database cannot be written into ${project}/${ANALYSIS}: BadResource: FileSystem.writeFile (${project}/${ANALYSIS}/compile_commands.json)`,
          }),
        ),
      );
      assert.deepStrictEqual(asked, []);
    });
  });

  it.effect("fails with CompileDatabaseUnreadable where the compile database holds none of the project's translation units", () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(findingNothing);

      const { project, result } = yield* runLint([], clangTidy, {
        writeDatabase: listing([]),
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          CompileDatabaseUnreadable.make({
            message: `The compile database ${project}/${DATABASE} holds no translation unit below ${project}/Source: the build tool wrote it for another project.`,
          }),
        ),
      );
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

      deepStrictEqual(
        failure,
        asPrinted(
          CompileDatabaseUnreadable.make({
            message: `The compile database ${project}/${DATABASE} cannot be read: ${mistypedAt([], CompileDatabase.ast)}`,
          }),
        ),
      );
    });
  });
});
