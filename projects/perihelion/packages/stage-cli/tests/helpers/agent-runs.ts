import { ownProcessId, unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Function, Number, Option, Path, pipe, Predicate, String, Tuple } from 'effect';
import { ChildProcess } from 'effect/process';

import { frameOf, profileText, switchTo } from '#tests/helpers/gpu-profiles.ts';
import { argumentsOf, withWrittenFiles, type WrittenFile } from '#tests/helpers/written-files.ts';

/**
 * The engine's programs that write a result file in agent mode: the editor, which runs the
 * game with `-game`, and its command-line build, which runs commandlets and the tests.
 */
const AGENT_PROGRAMS = ['UnrealEditor', 'UnrealEditor-Cmd'];

/**
 * The switch that names the file a run writes its log to.
 */
const LOG_SWITCH = '-ABSLOG=';

/**
 * The switch that names the file an agent-mode run writes its result file to.
 */
const RESULT_SWITCH = '-ResultFile=';

/**
 * The arguments of a command, where it is an agent-mode run of the engine's programs; none for another run.
 */
const agentRunOf = (command: ChildProcess.Command) => {
  const args = argumentsOf(command);

  if (!ChildProcess.isStandardCommand(command) || !Array.contains(args, '-AgentMode')) {
    return Option.none<readonly string[]>();
  }

  return pipe(
    Array.lastNonEmpty(String.split(command.command, '/')),
    Option.liftPredicate((program) => {
      return Array.contains(AGENT_PROGRAMS, program);
    }),
    Option.as(args),
  );
};

/**
 * A file's path as its folder and its name.
 */
const folderAndName = (file: string) => {
  return pipe(
    file,
    String.lastIndexOf('/'),
    Option.map((slash) => {
      return Tuple.make(String.slice(file, 0, slash), String.slice(file, slash + 1));
    }),
  );
};

/**
 * The file an agent-mode run of the engine's programs writes where its command line
 * names it with the switch; none for another run, and for one that names no such file.
 */
const namedFileOf = (fileSwitch: string) => {
  return (command: ChildProcess.Command): readonly WrittenFile[] => {
    return pipe(
      agentRunOf(command),
      Option.flatMap((args) => {
        return Array.findFirst(args, String.startsWith(fileSwitch));
      }),
      Option.map(String.slice(fileSwitch.length)),
      Option.flatMap(folderAndName),
      Option.toArray,
    );
  };
};

/**
 * Runs an effect whose agent-mode runs of the engine write the given result file where their command line names it
 * (`-ResultFile=`), as the engine does before it ends; for an effect run under `withScriptedProcesses`.
 */
export const withEngineResult = (result: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: namedFileOf(RESULT_SWITCH),
      text: result,
    });
  };
};

/**
 * Runs an effect whose agent-mode runs of the engine write the given log, the same
 * for each or by its command, where their command line names it (`-ABSLOG=`), as
 * the engine does while it runs; for an effect run under `withScriptedProcesses`.
 */
export const withRunLog = (log: ((command: ChildProcess.Command) => string) | string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: namedFileOf(LOG_SWITCH),
      text: log,
    });
  };
};

/**
 * The path, without its ending, of the log and the result file an engine run of the kind gives itself in a stand-in
 * project: in its `Saved/Logs/Runs`, after the kind, the test clock's time (the start of 1970, in UTC) and the process
 * id of the command line, which runs in the test's own process.
 */
export const runFilesStem = Effect.fnUntraced(function* (project: string, kind: string) {
  const path = yield* Path.Path;

  return path.join(project, 'Saved/Logs/Runs', `${kind}-1970.01.01-00.00.00-${yield* ownProcessId}`);
});

/**
 * The log of a run of the game whose materials all compiled, as the engine writes its lines, with the size the stage's
 * view rendered at: first at a scale it gave up, then at the one the frame was taken at.
 */
export const CLEAN_GAME_LOG = unindent`
  [2026.12.21-09.14.02:118][  0]LogInit: Display: Running engine for game: Perihelion
  [2026.12.21-09.14.09:204][  1]LogPerihelionStage: Display: The view renders at 1280x720 and is upscaled to 1280x720.
  [2026.12.21-09.14.10:871][  3]LogPerihelionStage: Display: The view renders at 1172x660 and is upscaled to 1920x1080.
  [2026.12.21-09.14.31:540][412]LogAgentCapture: Display: Wrote /stage/Saved/Agent/front.png
`;

/**
 * The result file of an agent-mode run the engine calls ok, with nothing
 * logged as an error, beside the fields the command does not read.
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
   "log": {"errors": 0, "warnings": 0, "errors_by_category": {}, "warnings_by_category": {}, "first_errors": []},
   "fallbacks": {}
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
 * The name a command line gives its capture: by the switch that takes one
 * frame, or by the console command that takes the settled frame of a sequence.
 */
const CAPTURE_NAMED = /-AgentCapture=(\S+)|Agent\.Capture (\S+)/u;

/**
 * How many frames of a sequence a command line has the engine write, and the folder it writes them into.
 */
const SEQUENCE_WRITTEN = /GameScreenshotSaveDirectory=\(Path="([^"]+)"\).*r\.DumpingMovie (\d+)/u;

/**
 * The file name a command line gives the CSV profile of its run.
 */
const PROFILE_NAMED = /csvprofile STARTFILE=([^\s,]+)/u;

/**
 * What the engine's agent capture writes for a capture of the name, by the end of each
 * file's name: the frame, its record and, where frame times are asked, their record.
 */
export const CAPTURE_FILE_ENDINGS = ['.png', '.json', '.perf.json'];

/**
 * The files a run of the game captures, in the captures folder beside its project: those of the endings written, the
 * frame times only where the run measures them; none for a run that captures nothing.
 */
const captureFilesOf = (endings: readonly string[]) => {
  return (command: ChildProcess.Command): readonly WrittenFile[] => {
    const args = argumentsOf(command);
    const measures = Array.some(args, String.includes('Agent.PerfCapture'));

    const named = pipe(
      args,
      Array.join(' '),
      String.match(CAPTURE_NAMED),
      Option.flatMap(([, taken, settled]) => {
        return Option.fromUndefinedOr(taken ?? settled);
      }),
    );

    return Option.all([Array.head(args), named]).pipe(
      Option.map(([project, name]) => {
        const folder = pipe(project, String.replace(/[^/]+$/u, 'Saved/Agent'));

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
 * The text a stand-in capture writes into each of its files: a record
 * as the engine's agent capture writes beside a frame, in part.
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
 * The frames of a sequence a run of the game writes, `MovieFrame00000.png` and on, in the folder its command line
 * names: as many as it asks for, or the given number at most; none for a run that writes no sequence.
 */
const sequenceFilesOf = (most: number) => {
  return (command: ChildProcess.Command): readonly WrittenFile[] => {
    return pipe(
      String.match(Array.join(argumentsOf(command), ' '), SEQUENCE_WRITTEN),
      Option.flatMap((groups) => {
        return Option.all([Option.fromUndefinedOr(groups[1]), Option.flatMap(Option.fromUndefinedOr(groups[2]), Number.parse)]);
      }),
      Option.map(([folder, count]) => {
        return Array.makeBy(Number.min(count, most), (index) => {
          return Tuple.make(folder, `MovieFrame${String.padStart(`${index}`, 5, '0')}.png`);
        });
      }),
      Option.getOrElse(Function.constant([])),
    );
  };
};

/**
 * The profile a command line names, in the profiles folder beside its project; none for a run that names none.
 */
const profileFileOf = (command: ChildProcess.Command): readonly WrittenFile[] => {
  const args = argumentsOf(command);
  const named = pipe(args, Array.join(' '), String.match(PROFILE_NAMED), Option.flatMap(Array.get(1)));

  return pipe(
    Option.all([Array.head(args), named]),
    Option.map(([project, file]) => {
      return Tuple.make(pipe(project, String.replace(/[^/]+$/u, 'Saved/Profiling/CSV')), file);
    }),
    Option.toArray,
  );
};

/**
 * The profile of a capture that measured two frames, the longer first.
 */
const MEASURED_PROFILE = profileText([frameOf(15, switchTo(0)), frameOf(35), frameOf(15)]);

/**
 * What a run of the game leaves for a capture: the files of the capture, the frames of its
 * sequence at most, the profile its frame times are taken in, the result file and its log.
 */
interface CaptureLeavings {
  readonly endings?: readonly string[];
  readonly frames?: number;
  readonly log?: string;
  readonly profile?: string;
  readonly record?: string;
  readonly result?: string;
}

/**
 * Runs an effect whose runs of the game leave a capture as the engine does: the files of the capture
 * (those of the endings given, every one by default, holding the record's text given, a record of the
 * engine's shape by default), the frames of its sequence (as many as asked for, or the number given
 * at most), the profile of its frame times (of two frames by default), the result file (a clean one
 * by default) and the log (of materials that all compiled by default), each where the command line
 * names it; for an effect run under `withScriptedProcesses`.
 */
export const withCapture = ({ endings = CAPTURE_FILE_ENDINGS, frames = Infinity, log = CLEAN_GAME_LOG, profile = MEASURED_PROFILE, record = CAPTURE_RECORD_TEXT, result = CLEAN_RESULT_TEXT }: CaptureLeavings = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    const captured = withCaptureFiles(endings, record)(withEngineResult(result)(withRunLog(log)(effect)));

    const profiled = withWrittenFiles(captured, {
      filesOf: profileFileOf,
      text: profile,
    });

    return withWrittenFiles(profiled, {
      filesOf: sequenceFilesOf(frames),
      text: '',
    });
  };
};

/**
 * What a bench of the game leaves: its profile, its log and its result file.
 */
interface BenchLeavings {
  readonly log: string;
  readonly profile?: string;
  readonly result?: string;
}

/**
 * Runs an effect whose bench of the game leaves the given log, the result file (a
 * clean one by default) and the profile, each where its command line names it, and
 * no profile where none is given; for an effect run under `withScriptedProcesses`.
 */
export const withBench = ({ log, profile, result = CLEAN_RESULT_TEXT }: BenchLeavings) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(withEngineResult(result)(withRunLog(log)(effect)), {
      filesOf: Predicate.isUndefined(profile) ? Function.constant([]) : profileFileOf,
      text: profile ?? '',
    });
  };
};
