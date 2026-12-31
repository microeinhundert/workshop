import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Predicate, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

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
        "entries": [],
        "errors": 0
      },
      {
        "testDisplayName": "places the stage upstage of the audience, along +X",
        "fullTestPath": "Perihelion.StageSpace.Position.places the stage upstage of the audience, along +X",
        "state": "Fail",
        "entries": [
          {
            "event": {"type": "Info", "message": "The stage stands upstage of the row A", "context": "", "artifact": "00000000000000000000000000000000"},
            "filename": "",
            "lineNumber": -1,
            "timestamp": "2026.12.20-13.17.42"
          },
          {
            "event": {"type": "Error", "message": "Expected 'How far upstage' to be 4.000000, but it was 3.000000.", "context": "", "artifact": "00000000000000000000000000000000"},
            "filename": "",
            "lineNumber": -1,
            "timestamp": "2026.12.20-13.17.42"
          },
          {
            "event": {"type": "Error", "message": "Expected 'It is upstage' to be true.\\r\\n", "context": "", "artifact": "00000000000000000000000000000000"},
            "filename": "/stage/Source/Perihelion/Private/Tests/StageSpaceSpec.cpp",
            "lineNumber": 31,
            "timestamp": "2026.12.20-13.17.42"
          }
        ],
        "errors": 2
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
 * does before it ends; for an effect run under `withScriptedProcesses`.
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
 * as the engine does before it ends; for an effect run under `withScriptedProcesses`.
 */
export const withAutomationReport = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, report: string) => {
  return withWrittenFiles(effect, {
    filesOf: fileInFolder(reportFolderOf, 'index.json'),
    text: report,
  });
};

/**
 * Runs an effect as {@link withAutomationReport} does, but of the parts of a run shared out
 * (`--parts`) only the one of the number given, from 1 on, writes the report, and the others end without one.
 */
export const withPartReport = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, part: number, report: string) => {
  return withWrittenFiles(effect, {
    filesOf: (command) => {
      return Array.filter(fileInFolder(reportFolderOf, 'index.json')(command), ([folder]) => {
        return String.endsWith(folder, `part-${part}`);
      });
    },
    text: report,
  });
};

/**
 * Runs an effect whose runs of the MCP client write the given record as `mcp.json` into the folder they are given, as
 * the client does before it ends; for an effect run under `withScriptedProcesses`.
 */
export const withMcpRecord = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, record: string) => {
  return withWrittenFiles(effect, {
    filesOf: fileInFolder(mcpRecordFolderOf, 'mcp.json'),
    text: record,
  });
};
