import { commandRuns, type ProcessAnswer, withEnvironment } from '@microeinhundert/test-kit';
import { Array, ByteSize, Effect, type FileSystem, Function, Option, type Path, pipe, type PlatformError } from 'effect';
import { CliError } from 'effect/cli';
import type { ChildProcessSpawner } from 'effect/process';

import { stageCommand } from '#src/app/cli/stage-command.ts';
import { ClangTidy } from '#src/features/source-lint/api/clang-tidy.ts';
import type { ClangTidyPort } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { HostCapacity } from '#src/shared/api/host-capacity.ts';
import type { StageProject } from '#src/shared/api/stage-project.ts';
import type { HostResources } from '#src/shared/model/host-capacity.ts';
import { passingTools, withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { engineRoot } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage } from '#tests/helpers/stand-in-project.ts';
import { withAutomationReport } from '#tests/helpers/written-files.ts';

/**
 * The `stage` command line as it parses arguments.
 */
const runStageCommand = commandRuns(stageCommand);

/**
 * A clang-tidy for the commands that lint nothing: looking for it is a defect of the test.
 */
const NO_CLANG_TIDY = ClangTidy.of({
  find: Effect.die(new Error('a stage command test looked for clang-tidy')),
});

/**
 * A machine that holds one run of the engine.
 */
const SMALL_HOST: HostResources = {
  memory: ByteSize.gibibytes(16),
  threads: 8,
};

/**
 * The `stage` command line, run on the given arguments, with the given clang-tidy, or none
 * to look for, on the given machine, or one that holds one engine.
 */
export const stage = (args: readonly string[], clangTidy: ClangTidyPort = NO_CLANG_TIDY, host: HostResources = SMALL_HOST) => {
  return runStageCommand(args).pipe(Effect.provideService(ClangTidy, clangTidy), Effect.provideService(HostCapacity, HostCapacity.of(host)));
};

/**
 * What the stand-in engine writes as it runs, and what the stand-in project holds
 * beside what every one holds: nothing by default, the report of its Automation
 * tests where a case gives one, the Generator's sources where a case reads them.
 */
export type EngineWrites = <Value, Failure, Requirements>(
  effect: Effect.Effect<Value, Failure, Requirements>,
) => Effect.Effect<Value, Failure | PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Requirements | StageProject>;

/**
 * A stand-in engine that writes the report of a run in which the one Automation test passed.
 */
export const passingReport: EngineWrites = (effect) => {
  return withAutomationReport(effect, '{"succeeded":1,"succeededWithWarnings":0,"failed":0,"notRun":0,"inProcess":0,"tests":[{"fullTestPath":"Perihelion.PlanModel.reads a plan","state":"Success","duration":0.5,"entries":[]}]}');
};

/**
 * Runs the command line on a machine as {@link runStage} does on one that holds a single engine.
 */
export const runStageOn = (host: HostResources) => {
  return Effect.fnUntraced(function* (args: readonly string[], engineWrites: EngineWrites = Function.identity, answer: (line: string) => ProcessAnswer = passingTools) {
    const engine = yield* engineRoot;
    const project = yield* builtStageRoot;

    const run = yield* withScriptedProcesses(
      stage(args, NO_CLANG_TIDY, host).pipe(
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
};

/**
 * Runs the command line on the arguments in a built stand-in project with a stand-in engine, every process scripted to
 * pass: the command lines it started, the processes themselves, the folders, and how it ended.
 */
export const runStage = runStageOn(SMALL_HOST);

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
