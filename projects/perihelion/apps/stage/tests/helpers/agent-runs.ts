import { unindent } from '@microeinhundert/effect-kit';
import { Array, type Effect, Function, Option, pipe, String, Tuple } from 'effect';
import { ChildProcess } from 'effect/process';

import { argumentsOf, withWrittenFiles, type WrittenFile } from '#tests/helpers/stage-fixtures.ts';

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
 * The log an agent-mode run of the game writes into the log folder beside its project, under the project's name; none
 * for another run.
 */
const gameLogOf = (command: ChildProcess.Command): readonly WrittenFile[] => {
  return pipe(
    agentRunOf(command),
    Option.filter(({ args }) => {
      return Array.contains(args, '-game');
    }),
    Option.flatMap(({ args }) => {
      return logFolderOf(args);
    }),
    Option.map((folder) => {
      return Tuple.make(folder, 'Perihelion.log');
    }),
    Option.toArray,
  );
};

/**
 * Runs an effect whose agent-mode runs of the game write the given log into the log folder, as the engine does while it
 * runs; for an effect run under `withScriptedProcesses`.
 */
export const withGameLog = (log: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: gameLogOf,
      text: log,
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
 * Runs an effect whose runs of the game write the files of their capture before they start, as the engine's agent
 * capture does before it ends: those of the endings given, every one by default; for an effect run under
 * `withScriptedProcesses`.
 */
export const withCaptureFiles = (endings: readonly string[] = CAPTURE_FILE_ENDINGS) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: captureFilesOf(endings),
      text: 'captured',
    });
  };
};

/**
 * What a run of the game leaves for a capture: the files of the capture, the result file and the log.
 */
interface CaptureLeavings {
  readonly endings?: readonly string[];
  readonly log?: string;
  readonly result?: string;
}

/**
 * Runs an effect whose runs of the game leave a capture as the engine does: the files of the capture (those of the
 * endings given, every one by default), the result file (a clean one by default) and the log (one of materials that
 * all compiled by default); for an effect run under `withScriptedProcesses`.
 */
export const withCapture = ({ endings = CAPTURE_FILE_ENDINGS, log = CLEAN_GAME_LOG, result = CLEAN_RESULT_TEXT }: CaptureLeavings = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withCaptureFiles(endings)(withEngineResult(result)(withGameLog(log)(effect)));
  };
};
