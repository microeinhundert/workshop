import { type ProcessAnswer, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, type FileSystem, Function, Option, type Path, pipe, type PlatformError } from 'effect';
import { CliError } from 'effect/cli';
import type { ChildProcessSpawner } from 'effect/process';

import { stageCommand } from '#src/app/cli/stage-command.ts';
import { ReferenceBrowser } from '#src/features/reference/api/reference-browser.ts';
import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import type { StageProject } from '#src/shared/api/stage-project.ts';
import type { ClangTidyPort } from '#src/shared/model/clang-tidy-port.ts';
import { runsOf } from '#tests/helpers/command-runs.ts';
import { builtStageRoot, engineRoot, inStage, passingTools, withAutomationReport, withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * The `stage` command line as it parses arguments.
 */
const runStageCommand = runsOf(stageCommand);

/**
 * A reference browser for the commands that open none: opening a page is a defect of the test.
 */
const NO_REFERENCE_BROWSER = ReferenceBrowser.of({
  open: () => {
    return Effect.die(new Error('a stage command test opened a reference page'));
  },
});

/**
 * A clang-tidy for the commands that lint nothing: looking for it is a defect of the test.
 */
const NO_CLANG_TIDY = ClangTidy.of({
  find: Effect.die(new Error('a stage command test looked for clang-tidy')),
});

/**
 * The `stage` command line, run on the given arguments, with no reference browser to open and the given clang-tidy, or
 * none to look for.
 */
export const stage = (args: readonly string[], clangTidy: ClangTidyPort = NO_CLANG_TIDY) => {
  return runStageCommand(args).pipe(Effect.provideService(ReferenceBrowser, NO_REFERENCE_BROWSER), Effect.provideService(ClangTidy, clangTidy));
};

/**
 * What the stand-in engine writes as it runs, and what the stand-in project holds beside what every one holds: nothing
 * by default, the report of its Automation tests where a case gives one, the Generator's sources where a case reads
 * them.
 */
export type EngineWrites = <Value, Failure, Requirements>(
  effect: Effect.Effect<Value, Failure, Requirements>,
) => Effect.Effect<Value, Failure | PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Requirements | StageProject>;

/**
 * A stand-in engine that writes the report of a run in which the one Automation test passed.
 */
export const passingReport: EngineWrites = (effect) => {
  return withAutomationReport(effect, '{"succeeded":1,"succeededWithWarnings":0,"failed":0,"notRun":0,"inProcess":0,"tests":[]}');
};

/**
 * Runs the command line on the arguments in a built stand-in project with a stand-in engine, every process scripted to
 * pass: the command lines it started, the processes themselves, the folders, and how it ended.
 */
export const runStage = Effect.fnUntraced(function* (args: readonly string[], engineWrites: EngineWrites = Function.identity, answer: (line: string) => ProcessAnswer = passingTools) {
  const engine = yield* engineRoot;
  const project = yield* builtStageRoot;

  const run = yield* withScriptedProcesses(
    stage(args).pipe(
      engineWrites,
      inStage(project),
      withEnvironment({
        UNREAL_ENGINE_ROOT: engine,
      }),
    ),
    answer,
  );

  return {
    engine,
    lines: Array.map(run.processes, ({ line }) => {
      return line;
    }),
    processes: run.processes,
    project,
    result: run.result,
  };
});

/**
 * The arguments of a call of the level toolset's `GetCurrentLevel`, as the client is given them: compact JSON.
 */
export const LEVEL_CALL_ARGUMENTS = '{"toolset_name":"EditorToolset.LevelToolset","tool_name":"GetCurrentLevel","arguments":{}}';

/**
 * A flag's value a command line refuses: the flag, the text as typed and the sentence a person reads after them.
 */
interface FlagRefusal {
  readonly expected: string;
  readonly option: string;
  readonly value: string;
}

/**
 * The failure of a command line that refuses one flag's value before anything runs, whole: its help, shown for the
 * command's path, with the `InvalidValue` that names the flag, the text and the sentence.
 */
export const flagRefused = (commandPath: readonly string[], { expected, option, value }: FlagRefusal) => {
  return CliError.ShowHelp.make({
    commandPath,
    errors: [
      CliError.InvalidValue.make({
        expected,
        kind: 'flag',
        option,
        value,
      }),
    ],
  });
};

/**
 * The last command line a run started, empty where it started none.
 */
export const lastLine = (lines: readonly string[]) => {
  return pipe(Array.last(lines), Option.getOrElse(Function.constant('')));
};
