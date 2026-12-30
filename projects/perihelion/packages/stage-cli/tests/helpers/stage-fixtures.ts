import { provideBuilt, unindent } from '@microeinhundert/effect-kit';
import { failing, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Layer, Option, Path, pipe, Predicate, Ref, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { HostPlatform } from '#src/shared/api/host-platform.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { type EnginePlatform, LINUX, MAC } from '#src/shared/model/engine-platform.ts';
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
  platform: MAC,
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
 * The programs of the same engine on Linux.
 */
export const LINUX_ENGINE: UnrealEngine = {
  buildScript: '/engine/Engine/Build/BatchFiles/Linux/Build.sh',
  editor: '/engine/Engine/Binaries/Linux/UnrealEditor',
  editorCommandLine: '/engine/Engine/Binaries/Linux/UnrealEditor-Cmd',
  mcpClient: '/engine/Engine/Extras/AgentTools/mcp/mcp_smoke.py',
  platform: LINUX,
  python: '/engine/Engine/Binaries/ThirdParty/Python3/3.13/Linux/bin/python3',
};

/**
 * Runs an effect on a system, whichever the test itself runs on.
 */
export const onPlatform = (platform: EnginePlatform) => {
  return provideBuilt(Layer.succeed(HostPlatform, platform));
};

/**
 * Runs an effect with the stage project at a folder, on a Mac where no other system is named.
 */
export const inStage = (root: string, platform: EnginePlatform = MAC) => {
  return provideBuilt(StageProject.layerAt(root).pipe(Layer.provideMerge(Layer.succeed(HostPlatform, platform))));
};

/**
 * How the stand-in processes answer by default: Xcode and its
 * Metal toolchain pass, and every engine program ends with 0.
 */
export const passingTools = Function.constant(printing(''));

/**
 * Answers as {@link passingTools} does but for the program a command line starts
 * with, which fails with exit code 1, printing the given text to standard error.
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
 * Runs an effect with a scripted spawner that answers as `answer`
 * says, and returns what it started with the effect's result.
 */
export const withScriptedProcesses = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, answer: (line: string) => ProcessAnswer = passingTools) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const result = yield* effect.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)), Effect.result);
  const processes = yield* Ref.get(started);

  return {
    processes,
    result,
  };
});

/**
 * A report of the Automation tests as the engine writes it with `-ReportExportPath`, a byte-order mark first: one test
 * passed and one failed, beside the fields the command does not read.
 */
export const AUTOMATION_REPORT_TEXT = unindent`
  \uFEFF{
    "devices": [],
    "reportCreatedOn": "2026.12.20-13.17.43",
    "succeeded": 1,
    "succeededWithWarnings": 0,
    "failed": 1,
    "notRun": 0,
    "inProcess": 0,
    "totalDuration": 0.08,
    "comparisonExported": false,
    "comparisonExportDirectory": "",
    "tests": [
      {
        "testDisplayName": "keeps the audience’s right at +Y",
        "fullTestPath": "Perihelion.StageSpace.Position.keeps the audience’s right at +Y",
        "state": "Success",
        "errors": 0
      },
      {
        "testDisplayName": "places the stage upstage of the audience, along +X",
        "fullTestPath": "Perihelion.StageSpace.Position.places the stage upstage of the audience, along +X",
        "state": "Fail",
        "errors": 1
      }
    ]
  }
`;

/**
 * The switch with which the engine exports the report of its Automation tests to a folder.
 */
const REPORT_EXPORT_SWITCH = '-ReportExportPath=';

/**
 * The switch before the folder the engine's MCP client writes the record of its run to.
 */
const MCP_RECORD_SWITCH = '--out';

/**
 * The arguments of a command, none for a pipeline.
 */
export const argumentsOf = (command: ChildProcess.Command) => {
  if (!ChildProcess.isStandardCommand(command)) {
    return [];
  }

  return Array.map(command.args, String.String);
};

/**
 * The folder a command exports the report of its Automation tests to, none for a command that exports none.
 */
const reportFolderOf = (command: ChildProcess.Command) => {
  return pipe(argumentsOf(command), Array.findFirst(String.startsWith(REPORT_EXPORT_SWITCH)), Option.map(String.slice(REPORT_EXPORT_SWITCH.length)));
};

/**
 * The folder a run of the MCP client writes its record to, none for a run that writes none.
 */
const mcpRecordFolderOf = (command: ChildProcess.Command) => {
  const args = argumentsOf(command);

  return pipe(
    Array.findFirstIndex(args, (arg) => {
      return arg === MCP_RECORD_SWITCH;
    }),
    Option.flatMap((index) => {
      return Array.get(args, index + 1);
    }),
  );
};

/**
 * A file a stand-in engine program writes before it starts: the folder it goes into and its name.
 */
export type WrittenFile = readonly [folder: string, file: string];

/**
 * What an effect run under {@link withWrittenFiles} needs besides its own: the files, their paths and the processes.
 */
export type WrittenFilesServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path;

/**
 * The files a stand-in engine program writes before it starts, read from its command line, and their text: the same
 * for every program, or read from the program's command line as well.
 */
interface WrittenFiles {
  readonly filesOf: (command: ChildProcess.Command) => readonly WrittenFile[];
  readonly text: ((command: ChildProcess.Command) => string) | string;
}

/**
 * The file of the name a program writes into the folder its command line names, none for a program that names none.
 */
const fileInFolder = (folderOf: (command: ChildProcess.Command) => Option.Option<string>, file: string) => {
  return (command: ChildProcess.Command): readonly WrittenFile[] => {
    return Option.toArray(
      Option.map(folderOf(command), (folder) => {
        return Tuple.make(folder, file);
      }),
    );
  };
};

/**
 * Runs an effect whose processes write files before they start, as the engine
 * does before it ends; for an effect run under {@link withScriptedProcesses}.
 */
export const withWrittenFiles = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, { filesOf, text }: WrittenFiles) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const textOf = Predicate.isString(text) ? Function.constant(text) : text;

  /**
   * Writes a file of the program's into its folder, which it creates first.
   */
  const write = (command: ChildProcess.Command) => {
    return Effect.fnUntraced(function* ([folder, file]: WrittenFile) {
      yield* fileSystem.makeDirectory(folder, {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(folder, file), textOf(command));
    });
  };

  return yield* Effect.updateService(effect, ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
    return ChildProcessSpawner.make(
      Effect.fnUntraced(function* (command) {
        yield* Effect.forEach(filesOf(command), write(command), {
          concurrency: 1,
          discard: true,
        });

        return yield* spawner.spawn(command);
      }),
    );
  });
});

/**
 * Runs an effect whose engine runs write the given report as `index.json` into the folder they export their report to,
 * as the engine does before it ends; for an effect run under {@link withScriptedProcesses}.
 */
export const withAutomationReport = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, report: string) => {
  return withWrittenFiles(effect, {
    filesOf: fileInFolder(reportFolderOf, 'index.json'),
    text: report,
  });
};

/**
 * Runs an effect as {@link withAutomationReport} does, but of the parts of a run shared out
 * (`--parts`) only the first writes the report, and the others end without one.
 */
export const withFirstPartReport = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, report: string) => {
  return withWrittenFiles(effect, {
    filesOf: (command) => {
      return Array.filter(fileInFolder(reportFolderOf, 'index.json')(command), ([folder]) => {
        return String.endsWith(folder, 'part-1');
      });
    },
    text: report,
  });
};

/**
 * Runs an effect whose runs of the MCP client write the given record as `mcp.json` into the folder they are given, as
 * the client does before it ends; for an effect run under {@link withScriptedProcesses}.
 */
export const withMcpRecord = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, record: string) => {
  return withWrittenFiles(effect, {
    filesOf: fileInFolder(mcpRecordFolderOf, 'mcp.json'),
    text: record,
  });
};
