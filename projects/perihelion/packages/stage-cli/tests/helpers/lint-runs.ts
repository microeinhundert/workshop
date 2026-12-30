import { type ProcessAnswer, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, type FileSystem, Function, Option, type Path, pipe, type PlatformError, type Schema, String } from 'effect';
import { TestConsole } from 'effect/testing';

import type { ClangTidyPort, TidyRequest, TidyRun } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { passingTools, withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { stage } from '#tests/helpers/stage-runs.ts';
import { printingTidy } from '#tests/helpers/stand-in-clang-tidy.ts';
import { CUES, LASERS, withCompileDatabase } from '#tests/helpers/stand-in-compile-database.ts';
import { engineRoot } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * Writes the compile database the stand-in build tool leaves in a project.
 */
export type DatabaseWriter = (project: string) => Effect.Effect<void, PlatformError.PlatformError | Schema.SchemaError, FileSystem.FileSystem | Path.Path>;

/**
 * Writes a compile database that lists the given sources of the project.
 */
export const listing = (sources: readonly string[]): DatabaseWriter => {
  return (project) => {
    return withCompileDatabase(project, sources);
  };
};

/**
 * The compile database the stand-in build tool leaves by default: one that lists {@link CUES} and {@link LASERS}.
 */
export const BOTH_SOURCES = listing([CUES, LASERS]);

/**
 * What a lint that stopped while it fixed a header through {@link CUES} says on standard error.
 */
export const STOPPED_IN_HEADER = `The lint stopped while it fixed a header through ${CUES}, so the reflection headers may be stale, and clang-tidy then reports errors that are none: run \`npm run unreal:build\`, which generates them again.`;

/**
 * How a run of `lint` is set up: the compile database the stand-in build tool leaves, and how its processes answer.
 */
interface LintSetup {
  readonly processes?: (line: string) => ProcessAnswer;
  readonly writeDatabase?: DatabaseWriter;
}

/**
 * Runs `lint` with the given flags in a built stand-in project, with a stand-in engine and the
 * given clang-tidy, after writing the compile database the stand-in build tool leaves
 * ({@link BOTH_SOURCES} by default), its processes answering as `processes` says (each passing
 * by default): the command lines it started, what it printed, the project and how it ended.
 */
export const runLint = Effect.fnUntraced(function* (flags: readonly string[], clangTidy: ClangTidyPort, { processes = passingTools, writeDatabase = BOTH_SOURCES }: LintSetup = {}) {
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
    processes,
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
export const projectOf = (file: string) => {
  const end = pipe(file, String.indexOf('/Source/'), Option.getOrElse(Function.constant(file.length)));

  return String.slice(file, 0, end);
};

/**
 * A finding the stand-in clang-tidy prints: its place relative to
 * the project (`<file>:<line>:<column>`), its check and its message.
 */
export interface StandInFinding {
  readonly check: string;
  readonly message: string;
  readonly place: string;
}

/**
 * The stand-in clang-tidy's answer to a run over a source file of the project: the
 * findings it prints, given whether a run has applied fixes to the file already.
 */
export const answering = (findingsOf: (source: string, isFixed: boolean) => readonly StandInFinding[]) => {
  return ({ file }: TidyRequest, isFixed: boolean): TidyRun => {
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
export const findingNothing = answering(Function.constant([]));
