import { provideBuilt, unindent } from '@microeinhundert/effect-kit';
import { failing, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Ref, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { StageProject } from '#src/shared/api/stage-project.ts';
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
  return provideBuilt(StageProject.layerAt(root));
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
        "testDisplayName": "keeps stage right of the audience at +Y",
        "fullTestPath": "Perihelion.StageSpace.Position.keeps stage right of the audience at +Y",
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
const argumentsOf = (command: ChildProcess.Command) => {
  if (!ChildProcess.isStandardCommand(command)) {
    return [];
  }

  return Array.map(command.args, globalThis.String);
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
type WrittenFile = readonly [folder: string, file: string];

/**
 * The files a stand-in engine program writes before it starts, read from its command line, and their text.
 */
interface WrittenFiles {
  readonly filesOf: (command: ChildProcess.Command) => readonly WrittenFile[];
  readonly text: string;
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
 * Runs an effect whose processes write files before they start, as the engine does before it ends; for an effect run
 * under {@link withScriptedProcesses}.
 */
const withWrittenFiles = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, { filesOf, text }: WrittenFiles) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  /**
   * Writes a file into its folder, which it creates first.
   */
  const write = Effect.fnUntraced(function* ([folder, file]: WrittenFile) {
    yield* fileSystem.makeDirectory(folder, {
      recursive: true,
    });
    yield* fileSystem.writeFileString(path.join(folder, file), text);
  });

  return yield* Effect.updateService(effect, ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
    return ChildProcessSpawner.make(
      Effect.fnUntraced(function* (command) {
        yield* Effect.forEach(filesOf(command), write, {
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
 * Runs an effect whose runs of the MCP client write the given record as `mcp.json` into the folder they are given, as
 * the client does before it ends; for an effect run under {@link withScriptedProcesses}.
 */
export const withMcpRecord = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, record: string) => {
  return withWrittenFiles(effect, {
    filesOf: fileInFolder(mcpRecordFolderOf, 'mcp.json'),
    text: record,
  });
};

/**
 * The folder beside a stand-in project that stands in for the engine's log folder, where an agent-mode run writes its
 * result file (the stand-in layout's `editorLogs`).
 */
const STAND_IN_LOGS = 'Saved/Logs';

/**
 * The result file an agent-mode run of the engine's command line writes into the log folder beside its project, as the
 * process the scripted spawner starts (its process id is always 1); none for another run.
 */
const resultFileOf = (command: ChildProcess.Command): readonly WrittenFile[] => {
  const args = argumentsOf(command);

  if (!ChildProcess.isStandardCommand(command) || !String.endsWith(command.command, '/UnrealEditor-Cmd') || !Array.contains(args, '-AgentMode')) {
    return [];
  }

  return pipe(
    Array.head(args),
    Option.map((project) => {
      return Tuple.make(pipe(project, String.replace(/[^/]+$/u, STAND_IN_LOGS)), 'UnrealEditor-Cmd-1.result.json');
    }),
    Option.toArray,
  );
};

/**
 * Runs an effect whose agent-mode runs of the engine's command line write the given result file into the log folder, as
 * the engine does before it ends; for an effect run under {@link withScriptedProcesses}.
 */
export const withEngineResult = (result: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: resultFileOf,
      text: result,
    });
  };
};

/**
 * The result file of an agent-mode run the engine calls ok, with nothing logged as an error, beside the fields the
 * command does not read.
 */
export const CLEAN_RESULT_TEXT = unindent`
  {
   "schema": 1,
   "kind": "ue_process_result",
   "exit_code": 0,
   "reason": "ok",
   "agent_mode": true,
   "exe": "UnrealEditor-Cmd",
   "pid": 1,
   "log": {"errors": 0, "warnings": 0, "errors_by_category": {}, "warnings_by_category": {}, "first_errors": []}
  }
`;

/**
 * The result file of an agent-mode run that exited with 0 but logged an error of the Generator's.
 */
export const UNCLEAN_RESULT_TEXT = unindent`
  {
   "schema": 1,
   "kind": "ue_process_result",
   "exit_code": 0,
   "reason": "ok",
   "agent_mode": true,
   "exe": "UnrealEditor-Cmd",
   "pid": 1,
   "log": {"errors": 1, "warnings": 1, "errors_by_category": {"LogPerihelionGenerate": 1}, "warnings_by_category": {"LogSavePackage": 1}, "first_errors": ["LogPerihelionGenerate: The Generator failed: The engine could not save /Game/Generated/Materials/Surface."]}
  }
`;

/**
 * The switch that names a capture.
 */
const CAPTURE_SWITCH = '-AgentCapture=';

/**
 * What the engine's agent capture writes for a capture of the name, by the end of each file's name: the frame, its
 * record and, where frame times are asked, their record.
 */
export const CAPTURE_FILE_ENDINGS = ['.png', '.json', '.perf.json'];

/**
 * The files a run of the game captures, in the captures folder beside its project: those of the endings written, the
 * frame times only where the run measures them; none for a run that captures nothing.
 */
const captureFilesOf = (endings: readonly string[]) => {
  return (command: ChildProcess.Command): readonly WrittenFile[] => {
    const args = argumentsOf(command);
    const measures = Array.some(args, String.startsWith('-AgentPerf='));

    return Option.all([Array.head(args), Array.findFirst(args, String.startsWith(CAPTURE_SWITCH))]).pipe(
      Option.map(([project, capture]) => {
        const folder = pipe(project, String.replace(/[^/]+$/u, 'Saved/Agent'));
        const name = pipe(capture, String.slice(CAPTURE_SWITCH.length));

        const written = Array.filter(endings, (ending) => {
          return ending !== '.perf.json' || measures;
        });

        return Array.map(written, (ending) => {
          return Tuple.make(folder, pipe(name, String.concat(ending)));
        });
      }),
      Option.getOrElse(Function.constant([])),
    );
  };
};

/**
 * Runs an effect whose runs of the game write the files of their capture before they start, as the engine's agent
 * capture does before it ends: those of the endings given, every one by default; for an effect run under
 * {@link withScriptedProcesses}.
 */
export const withCaptureFiles = (endings: readonly string[] = CAPTURE_FILE_ENDINGS) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: captureFilesOf(endings),
      text: 'captured',
    });
  };
};
