import { Array, Function, Option, pipe, type Predicate, Result, Schema, SchemaTransformation, String, Tuple } from 'effect';

import { counted } from '#src/shared/model/counted.ts';
import { type EngineResult, runSeed } from '#src/shared/model/engine-result.ts';
import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';

/**
 * The line in which a run logs its command line, early and with no time before it: `LogInit: Command Line:
 * <switches>`, the switches after the project as the engine logs them, the same text its result file holds.
 */
const CommandLineLine = Schema.String.pipe(Schema.decodeTo(Schema.TemplateLiteralParser(['LogInit: Command Line: ', Schema.String]), SchemaTransformation.passthroughSupertype()));

/**
 * Reads a line as the line of the command line, none where it is not that line.
 */
const decodeCommandLineLine = Schema.decodeOption(CommandLineLine);

/**
 * The line in which an agent-mode run logs the seed it drew, once the engine is up, after the time and frame the
 * engine puts first: `LogRun: Display: UE_RUN SEED <seed> t=<milliseconds>`.
 */
const SeedLine = Schema.String.pipe(Schema.decodeTo(Schema.TemplateLiteralParser([Schema.String, 'LogRun: Display: UE_RUN SEED ', Schema.String, ' t=', Schema.String]), SchemaTransformation.passthroughSupertype()));

/**
 * Reads a line as the line of the seed, none where it is not that line.
 */
const decodeSeedLine = Schema.decodeOption(SeedLine);

/**
 * What tells the log of a run of the game from the logs of other runs in the same folder: the capture it names
 * (`-AgentCapture=<name>`) and, where its result file holds them, its command line and the seed it drew, which is new
 * to every run, so a log the engine rotated to a backup or one of another instance is not taken for it.
 */
export interface RunTie {
  readonly capture: string;
  readonly commandLine: Option.Option<string>;
  readonly seed: Option.Option<string>;
}

/**
 * What ties a log to the run of the capture of the name that wrote the result file.
 */
export const runTieOf = (capture: string, result: EngineResult): RunTie => {
  return {
    capture,
    commandLine: Option.fromUndefinedOr(result.commandLine),
    seed: runSeed(result),
  };
};

/**
 * Parts in words, the last joined with `and`: `a`, `a and b`, `a, b and c`.
 */
const spokenList = (parts: readonly [string, ...string[]]) => {
  const last = Array.lastNonEmpty(parts);
  const rest = Array.initNonEmpty(parts);

  if (Array.isReadonlyArrayEmpty(rest)) {
    return last;
  }

  return `${Array.join(rest, ', ')} and ${last}`;
};

/**
 * What a log has to name to be the run's, in words: `-AgentCapture=front, its command line and seed 7`.
 */
export const describedTie = ({ capture, commandLine, seed }: RunTie) => {
  const named: readonly [string, ...string[]] = [
    `-AgentCapture=${capture}`,
    ...Option.toArray(Option.as(commandLine, 'its command line')),
    ...Option.toArray(
      Option.map(seed, (drawn) => {
        return `seed ${drawn}`;
      }),
    ),
  ];

  return spokenList(named);
};

/**
 * Whether a command line names the capture of the name as one of its switches.
 */
const namesCapture = (commandLine: string, capture: string) => {
  return Array.contains(String.split(commandLine, ' '), `-AgentCapture=${capture}`);
};

/**
 * Whether what a log holds agrees with what the result file gives: it is that, or the result file gives nothing.
 */
const agreesWhereGiven = (given: Option.Option<string>, isLogged: Predicate.Predicate<string>) => {
  return Option.match(given, {
    onNone: Function.constTrue,
    onSome: isLogged,
  });
};

/**
 * Whether a log's command line is the run's: it names the run's capture and, where the result file holds the run's
 * command line, is that command line.
 */
const isRunCommandLine = (tie: RunTie, logged: string) => {
  const isResultCommandLine = agreesWhereGiven(tie.commandLine, (commandLine) => {
    return commandLine === logged;
  });

  return namesCapture(logged, tie.capture) && isResultCommandLine;
};

/**
 * Whether a log is the one the run tied to wrote: its command line is the run's and, where the result file holds the
 * run's seed, it logs that seed.
 */
export const isLogOfRun = (tie: RunTie) => {
  return (log: string) => {
    const lines = String.split(log, '\n');

    const hasRunCommandLine = pipe(
      Array.findFirst(lines, (line) => {
        return decodeCommandLineLine(line);
      }),
      Option.exists((parts) => {
        return isRunCommandLine(tie, Tuple.get(parts, 1));
      }),
    );

    const hasRunSeed = agreesWhereGiven(tie.seed, (seed) => {
      return Array.some(lines, (line) => {
        return Option.exists(decodeSeedLine(line), (parts) => {
          return Tuple.get(parts, 2) === seed;
        });
      });
    });

    return hasRunCommandLine && hasRunSeed;
  };
};

/**
 * The engine's warning that a material failed to compile for a platform, so that the renderer draws its default
 * material in its place (`LogShaderCompilers: Warning: Failed to compile Material <path> for platform …, Default
 * Material will be used in game`): the material's path.
 */
const DEFAULT_MATERIAL_WARNING = /LogShaderCompilers: Warning: Failed to compile Material (\S+) for platform [^\n]*Default Material will be used in game/gu;

/**
 * The materials a log warns the engine drew its default material in place of, each once, in the order first warned of.
 */
const fallbackMaterials = (log: string) => {
  return pipe(
    log,
    String.matchAll(DEFAULT_MATERIAL_WARNING),
    Array.fromIterable,
    Array.map(([, material]) => {
      return Option.fromUndefinedOr(material);
    }),
    Array.getSomes,
    Array.dedupe,
  );
};

/**
 * The verdict of a run of the game, titled as its message names it, from the log it wrote: fails with
 * `EngineRunUnclean`, naming each material, where the engine drew its grey default material in place of one that did
 * not compile, which it warns of but does not count as an error.
 */
export const requireCompiledMaterials = (title: string, log: string): Result.Result<void, EngineRunUnclean> => {
  const materials = fallbackMaterials(log);

  if (Array.isReadonlyArrayEmpty(materials)) {
    return Result.void;
  }

  return Result.fail(
    EngineRunUnclean.make({
      message: `${title} drew the engine's grey default material in place of ${counted(materials.length, 'material')} that did not compile: ${Array.join(materials, ', ')}.`,
    }),
  );
};
