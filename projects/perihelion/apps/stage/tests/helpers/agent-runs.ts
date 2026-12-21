import { unindent } from '@microeinhundert/effect-kit';
import { Array, type Effect, Function, Option, pipe, Predicate, Record, String, Tuple } from 'effect';
import { ChildProcess } from 'effect/process';

import { argumentsOf, withWrittenFiles, type WrittenFile, type WrittenFilesServices } from '#tests/helpers/stage-fixtures.ts';

/**
 * The folder beside a stand-in project that stands in for the game's log folder, where an agent-mode `-game` run writes
 * its result file and its log (the stand-in layout's `gameLogs`).
 */
const STAND_IN_GAME_LOGS = 'Saved/Logs/Perihelion';

/**
 * The folder beside a stand-in project that stands in for the editor's log folder, where a commandlet or the tests
 * write their result file (the stand-in layout's `editorLogs`).
 */
const STAND_IN_EDITOR_LOGS = 'Saved/Logs/PerihelionEditor';

/**
 * The engine's programs that write a result file in agent mode: the editor, which runs the game with `-game`, and its
 * command-line build, which runs commandlets and the tests.
 */
const AGENT_PROGRAMS = ['UnrealEditor', 'UnrealEditor-Cmd'];

/**
 * The name of the program a command runs, and its arguments, where it is an agent-mode run of the engine's programs;
 * none for another run.
 */
const agentRunOf = (command: ChildProcess.Command) => {
  const args = argumentsOf(command);

  if (!ChildProcess.isStandardCommand(command) || !Array.contains(args, '-AgentMode')) {
    return Option.none();
  }

  return pipe(
    Array.lastNonEmpty(String.split(command.command, '/')),
    Option.liftPredicate((program) => {
      return Array.contains(AGENT_PROGRAMS, program);
    }),
    Option.map((program) => {
      return {
        args,
        program,
      };
    }),
  );
};

/**
 * The log folder beside the project a run names first where a stand-in project's runs log: the game's for a `-game`
 * run, the editor's for any other.
 */
const logFolderOf = (args: readonly string[]) => {
  const logs = Array.contains(args, '-game') ? STAND_IN_GAME_LOGS : STAND_IN_EDITOR_LOGS;

  return Option.map(Array.head(args), (project) => {
    return pipe(project, String.replace(/[^/]+$/u, logs));
  });
};

/**
 * The result file an agent-mode run of the engine writes into the log folder beside its project, named after its
 * program and the process id the scripted spawner gives (always 1): `UnrealEditor-Cmd-1.result.json` for a commandlet
 * or the tests, `UnrealEditor-1.result.json` for the game; none for another run.
 */
const resultFileOf = (command: ChildProcess.Command): readonly WrittenFile[] => {
  return pipe(
    agentRunOf(command),
    Option.flatMap(({ args, program }) => {
      return Option.map(logFolderOf(args), (folder) => {
        return Tuple.make(folder, `${program}-1.result.json`);
      });
    }),
    Option.toArray,
  );
};

/**
 * Runs an effect whose agent-mode runs of the engine write the given result file into the log folder, as the engine
 * does before it ends; for an effect run under `withScriptedProcesses`.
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
 * The log of the given name that an agent-mode run of the game writes into the log folder beside its project; none for
 * another run.
 */
const gameLogOf = (file: string) => {
  return (command: ChildProcess.Command): readonly WrittenFile[] => {
    return pipe(
      agentRunOf(command),
      Option.filter(({ args }) => {
        return Array.contains(args, '-game');
      }),
      Option.flatMap(({ args }) => {
        return logFolderOf(args);
      }),
      Option.map((folder) => {
        return Tuple.make(folder, file);
      }),
      Option.toArray,
    );
  };
};

/**
 * The log a run of the game writes: the line in which it logs its command line, the switches after the project as the
 * engine logs them, then the lines given.
 */
const runLogOf = (lines: string) => {
  return (command: ChildProcess.Command) => {
    return `LogInit: Command Line: ${Array.join(Array.drop(argumentsOf(command), 1), ' ')}\n${lines}`;
  };
};

/**
 * Runs an effect whose agent-mode runs of the game write their log as `Perihelion.log` into the log folder, naming the
 * run's command line before the given lines, as the engine does while it runs; for an effect run under
 * `withScriptedProcesses`.
 */
export const withGameLog = (lines: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: gameLogOf('Perihelion.log'),
      text: runLogOf(lines),
    });
  };
};

/**
 * The logs a run of the game leaves in the log folder, each its text by its file's name.
 */
type GameLogs = {
  readonly [Key in string]: string;
};

/**
 * Runs an effect whose agent-mode runs of the game leave the given logs, by their names, in the log folder, as they
 * stand: the logs of other runs beside the run's own (`Perihelion_2.log` of a second instance, a
 * `Perihelion-backup-<time>.log` the engine rotated); for an effect run under `withScriptedProcesses`.
 */
export const withGameLogs = (logs: GameLogs) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    const unwritten: Effect.Effect<Value, Failure, Requirements | WrittenFilesServices> = effect;

    return Array.reduce(Record.toEntries(logs), unwritten, (written, [file, log]) => {
      return withWrittenFiles(written, {
        filesOf: gameLogOf(file),
        text: log,
      });
    });
  };
};

/**
 * The log of a run of the game whose materials all compiled, as the engine writes its lines.
 */
export const CLEAN_GAME_LOG = unindent`
  [2026.12.21-09.14.02:118][  0]LogInit: Display: Running engine for game: Perihelion
  [2026.12.21-09.14.31:540][412]LogAgentCapture: Display: Wrote /stage/Saved/Agent/front.png
`;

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
 * The text a stand-in capture writes into each of its files: a record as the engine's agent capture writes beside a
 * frame, in part.
 */
export const CAPTURE_RECORD_TEXT = '{"name": "captured", "back_buffer": [1920, 1080], "cvars": {"r.ScreenPercentage": "0"}}';

/**
 * Runs an effect whose runs of the game write the files of their capture before they start, as the engine's agent
 * capture does before it ends: those of the endings given, every one by default, each holding the text given, a
 * capture's record by default; for an effect run under `withScriptedProcesses`.
 */
export const withCaptureFiles = (endings: readonly string[] = CAPTURE_FILE_ENDINGS, text = CAPTURE_RECORD_TEXT) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: captureFilesOf(endings),
      text,
    });
  };
};

/**
 * Runs an effect whose agent-mode runs of the game leave a folder of the given name where a log would be, which cannot
 * be read as one; for an effect run under `withScriptedProcesses`.
 */
export const withGameLogFolder = (name: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: (command) => {
        return Array.map(gameLogOf(name)(command), ([folder, file]) => {
          return Tuple.make(`${folder}/${file}`, 'stray');
        });
      },
      text: 'stray',
    });
  };
};

/**
 * What a run of the game leaves for a capture: the files of the capture, the result file and its log, either its own
 * lines under its command line or whole logs by their names.
 */
interface CaptureLeavings {
  readonly endings?: readonly string[];
  readonly log?: string;
  readonly logs?: GameLogs;
  readonly record?: string;
  readonly result?: string;
}

/**
 * Runs an effect whose runs of the game leave a capture as the engine does: the files of the capture (those of the
 * endings given, every one by default, holding the record's text given, a record of the engine's shape by default),
 * the result file (a clean one by default) and the logs given by their names, or else its own `Perihelion.log` under
 * its command line (of materials that all compiled by default); for an effect run under `withScriptedProcesses`.
 */
export const withCapture = ({ endings = CAPTURE_FILE_ENDINGS, log = CLEAN_GAME_LOG, logs, record = CAPTURE_RECORD_TEXT, result = CLEAN_RESULT_TEXT }: CaptureLeavings = {}) => {
  const logsWritten = Predicate.isUndefined(logs) ? withGameLog(log) : withGameLogs(logs);

  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withCaptureFiles(endings, record)(withEngineResult(result)(logsWritten(effect)));
  };
};
