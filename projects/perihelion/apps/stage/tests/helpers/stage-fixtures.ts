import { failing, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Function, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { stageLayoutAt, StageProject } from '#src/shared/api/stage-project.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * The `Build.version` of an Unreal Engine 5.9.0 install, as the launcher writes it.
 */
export const ENGINE_5_9_VERSION = {
  BranchName: '++UE5+Release-5.9',
  Changelist: 61_469_031,
  MajorVersion: 5,
  MinorVersion: 9,
  PatchVersion: 0,
};

/**
 * The programs of a stand-in engine that no test runs, for the run builders.
 */
export const STAND_IN_ENGINE: UnrealEngine = {
  buildScript: '/engine/Engine/Build/BatchFiles/Mac/Build.sh',
  editor: '/engine/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor',
  editorCommandLine: '/engine/Engine/Binaries/Mac/UnrealEditor-Cmd',
  mcpClient: '/engine/Engine/Extras/AgentTools/mcp/mcp_smoke.py',
  python: '/engine/Engine/Binaries/ThirdParty/Python3/3.13/Mac/bin/python3',
};

/**
 * A temporary engine root holding an install of Unreal Engine 5.9.
 */
export const engineRoot = temporaryDirectory({
  'Engine/Build/Build.version': ENGINE_5_9_VERSION,
});

/**
 * The files of a stage project that is not built yet.
 */
const PROJECT_FILES = {
  'Perihelion.uproject': {
    FileVersion: 3,
  },
};

/**
 * A temporary stage project whose editor modules are not built.
 */
export const unbuiltStageRoot = temporaryDirectory(PROJECT_FILES);

/**
 * A temporary stage project whose editor modules are built.
 */
export const builtStageRoot = temporaryDirectory({
  ...PROJECT_FILES,
  'Binaries/Mac/UnrealEditor.modules': {
    BuildId: '61469031',
    Modules: {},
  },
});

/**
 * Runs an effect with the stage project at a folder.
 */
export const inStage = (root: string) => {
  return Effect.provideServiceEffect(StageProject, stageLayoutAt(root));
};

/**
 * How the stand-in processes answer by default: Xcode and its Metal toolchain pass, and every engine program ends with
 * 0.
 */
export const passingTools = Function.constant(printing(''));

/**
 * Answers as {@link passingTools} does but for the program a command line starts with, which fails with exit code 1,
 * printing the given text to standard error.
 */
export const failingTool = (program: string, stderr: string) => {
  return (line: string): ProcessAnswer => {
    if (String.startsWith(line, `${program} `)) {
      return failing(stderr);
    }

    return passingTools();
  };
};

/**
 * Runs an effect with a scripted spawner that answers as `answer` says, and returns what it started with the effect's
 * result.
 */
export const withScriptedProcesses = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>, answer: (line: string) => ProcessAnswer = passingTools) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const result = yield* effect.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)), Effect.result);
  const processes = yield* Ref.get(started);

  return {
    processes,
    result,
  };
});
