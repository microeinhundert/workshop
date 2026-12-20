import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Effect, type FileSystem, Function, Option, type Path, pipe, type PlatformError, Ref, type Schema, String } from 'effect';
import { TestConsole } from 'effect/testing';

import type { ClangTidyPort, TidyRequest, TidyRun } from '#src/shared/model/clang-tidy-port.ts';
import { CUES, LASERS, LINT_FOLDER, MISSING_CLANG_TIDY, printingTidy, scriptedClangTidy, withCompileDatabase } from '#tests/helpers/lint-fixtures.ts';
import { builtStageRoot, engineRoot, inStage, withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';
import { stage } from '#tests/helpers/stage-runs.ts';

/**
 * A header both stand-in sources include.
 */
const SCORE_HEADER = 'Source/Perihelion/Private/Score/Score.h';

/**
 * Writes the compile database the stand-in build tool leaves in a project.
 */
type DatabaseWriter = (project: string) => Effect.Effect<void, PlatformError.PlatformError | Schema.SchemaError, FileSystem.FileSystem | Path.Path>;

/**
 * Writes a compile database that lists the given sources of the project.
 */
const listing = (sources: readonly string[]): DatabaseWriter => {
  return (project) => {
    return withCompileDatabase(project, sources);
  };
};

/**
 * The compile database the stand-in build tool leaves by default: one that lists {@link CUES} and {@link LASERS}.
 */
const BOTH_SOURCES = listing([CUES, LASERS]);

/**
 * Runs `lint` with the given flags in a built stand-in project, with a stand-in engine and the given clang-tidy, after
 * writing the compile database the stand-in build tool leaves: the command lines it started, what it printed, the
 * project and how it ended.
 */
const runLint = Effect.fnUntraced(function* (flags: readonly string[], clangTidy: ClangTidyPort, writeDatabase: DatabaseWriter = BOTH_SOURCES) {
  const engine = yield* engineRoot;
  const project = yield* builtStageRoot;

  yield* writeDatabase(project);

  const run = yield* withScriptedProcesses(
    stage(['lint', ...flags], clangTidy).pipe(
      inStage(project),
      withEnvironment({
        UNREAL_ENGINE_ROOT: engine,
      }),
    ),
  );

  const printed = yield* TestConsole.logLines;

  return {
    engine,
    lines: Array.map(run.processes, ({ line }) => {
      return line;
    }),
    printed,
    project,
    result: run.result,
  };
});

/**
 * The project folder of a source file the stand-in clang-tidy is given, which lies below the project's `Source/`.
 */
const projectOf = (file: string) => {
  const end = pipe(file, String.indexOf('/Source/'), Option.getOrElse(Function.constant(file.length)));

  return String.slice(file, 0, end);
};

/**
 * A finding the stand-in clang-tidy prints: its place relative to the project (`<file>:<line>:<column>`), its check
 * and its message.
 */
interface StandInFinding {
  readonly check: string;
  readonly message: string;
  readonly place: string;
}

/**
 * The stand-in clang-tidy's answer to a run over a source file of the project: the findings it prints, given whether a
 * run has applied fixes to the file already.
 */
const answering = (findingsOf: (source: string, isFixed: boolean) => readonly StandInFinding[]) => {
  return (file: string, isFixed: boolean): TidyRun => {
    const project = projectOf(file);
    const findings = findingsOf(String.slice(file, project.length + 1), isFixed);

    return printingTidy(
      Array.join(
        Array.map(findings, ({ check, message, place }) => {
          return `${project}/${place}: warning: ${message} [${check}]\n`;
        }),
        '',
      ),
    );
  };
};

/**
 * The stand-in clang-tidy finding nothing.
 */
const findingNothing = answering(Function.constant([]));

/**
 * A finding in a header both stand-in sources include, which each of their runs reports.
 */
const HEADER_FINDING: StandInFinding = {
  check: 'modernize-use-override',
  message: "'virtual' is redundant since the function is already declared 'override'",
  place: `${SCORE_HEADER}:12:3`,
};

/**
 * A finding of an unsafely fixed check in {@link CUES}.
 */
const NAMING_FINDING: StandInFinding = {
  check: 'readability-identifier-naming',
  message: "invalid case style for variable 'beam_count'",
  place: `${CUES}:7:8`,
};

/**
 * The requests of the runs that applied fixes, as `<file relative to the project> <checks>`.
 */
const fixRequestsOf = (requests: readonly TidyRequest[]) => {
  return Array.flatMap(requests, ({ file, fixes }) => {
    return Option.toArray(
      Option.map(fixes, (checks) => {
        return `${String.slice(file, projectOf(file).length + 1)} ${Array.join(checks, ',')}`;
      }),
    );
  });
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command', (it) => {
  it.effect("has the build tool write the compile database, analyses the project's own translation units over their spelled-out arguments, and passes where clang-tidy finds nothing", () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* scriptedClangTidy(findingNothing);
      const { engine, lines, printed, project, result } = yield* runLint([], clangTidy);
      const analysed = yield* readJson(`${project}/Intermediate/Lint/Analysis`, 'compile_commands.json');
      const asked = yield* Ref.get(requests);

      assert.strictEqual(result._tag, 'Success');
      assert.include(lines, `${engine}/Engine/Build/BatchFiles/Mac/Build.sh PerihelionEditor Mac Development -Project=${project}/Perihelion.uproject -Mode=GenerateClangDatabase -OutputDir=${project}/Intermediate/Lint -WaitMutex`);
      assert.deepStrictEqual(analysed, [
        {
          arguments: ['/usr/bin/clang++', '-std=c++20', '-IRuntime/Core/Public', `${project}/${CUES}`],
          directory: `${project}/Intermediate/Lint`,
          file: `${project}/${CUES}`,
        },
        {
          arguments: ['/usr/bin/clang++', '-std=c++20', '-IRuntime/Core/Public', `${project}/${LASERS}`],
          directory: `${project}/Intermediate/Lint`,
          file: `${project}/${LASERS}`,
        },
      ]);
      assert.deepStrictEqual(
        Array.sort(
          Array.map(asked, ({ database, file, fixes }) => {
            return `${database} ${file} ${Option.isSome(fixes)}`;
          }),
          String.Order,
        ),
        [`${project}/Intermediate/Lint/Analysis ${project}/${CUES} false`, `${project}/Intermediate/Lint/Analysis ${project}/${LASERS} false`],
      );
      assert.deepStrictEqual(printed, [`clang-tidy ${formatter.version} found nothing in the 2 translation units of Source/`]);
    });
  });

  it.effect('prints each finding as `file:line:column check message`, once and in the order of its place, and fails with LintFindingsReported', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(
        answering((source) => {
          if (source !== CUES) {
            return [HEADER_FINDING];
          }

          return [
            HEADER_FINDING,
            {
              check: 'bugprone-signed-bitwise',
              message: 'use of a signed integer operand with a binary bitwise operator',
              place: `${CUES}:40:9`,
            },
          ];
        }),
      );

      const { printed, result } = yield* runLint([], clangTidy);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'LintFindingsReported');
      assert.include(failure.message, 'found 2 problems');
      assert.include(failure.message, '`npm run unreal:lint -- --fix` fixes 1 of them');
      assert.deepStrictEqual(printed, [
        `${CUES}:40:9 bugprone-signed-bitwise use of a signed integer operand with a binary bitwise operator`,
        `${SCORE_HEADER}:12:3 modernize-use-override 'virtual' is redundant since the function is already declared 'override'`,
      ]);
    });
  });

  it.effect('with --fix applies the fixes of the safely fixed checks alone, to the units that report one, and fails with what is left', () => {
    return Effect.gen(function* () {
      const { clangTidy, requests } = yield* scriptedClangTidy(
        answering((source, isFixed) => {
          if (source !== CUES) {
            return [
              {
                check: 'misc-use-internal-linkage',
                message: "function 'Sweep' can be made static or moved into an anonymous namespace",
                place: `${LASERS}:3:7`,
              },
            ];
          }

          if (isFixed) {
            return [NAMING_FINDING];
          }

          return [
            NAMING_FINDING,
            {
              check: 'modernize-use-nullptr',
              message: 'use nullptr',
              place: `${CUES}:20:3`,
            },
          ];
        }),
      );

      const { printed, result } = yield* runLint(['--fix'], clangTidy);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const asked = yield* Ref.get(requests);

      assert.deepStrictEqual(fixRequestsOf(asked), [`${CUES} modernize-use-nullptr`]);
      assert.strictEqual(failure._tag, 'LintFindingsReported');
      assert.include(failure.message, 'found 2 problems');
      assert.notInclude(failure.message, '--fix');
      assert.deepStrictEqual(printed, [
        `fixed modernize-use-nullptr through ${CUES}`,
        `${CUES}:7:8 readability-identifier-naming invalid case style for variable 'beam_count'`,
        `${LASERS}:3:7 misc-use-internal-linkage function 'Sweep' can be made static or moved into an anonymous namespace`,
      ]);
    });
  });

  it.effect('fails with ClangTidyFailed, quoting it, where clang-tidy ends with another code than 0 and reports nothing', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(() => {
        return {
          exitCode: 1,
          output: 'error: no input files [clang-diagnostic-error]\n',
        };
      });

      const { result } = yield* runLint([], clangTidy, listing([CUES]));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ClangTidyFailed');
      assert.deepInclude(failure, {
        output: 'error: no input files [clang-diagnostic-error]',
      });
    });
  });

  it.effect("fails with CompileDatabaseUnreadable where the compile database holds none of the project's translation units", () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(findingNothing);
      const { result } = yield* runLint([], clangTidy, listing([]));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'CompileDatabaseUnreadable');
    });
  });

  it.effect('fails with CompileDatabaseUnreadable, naming the file, where the build tool left a compile database that is not one', () => {
    return Effect.gen(function* () {
      const { clangTidy } = yield* scriptedClangTidy(findingNothing);

      const { project, result } = yield* runLint([], clangTidy, (folder: string) => {
        return writeFiles(folder, {
          [`${LINT_FOLDER}/compile_commands.json`]: '{"file": "Cues.cpp"}',
        });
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
