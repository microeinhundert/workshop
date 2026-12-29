import { type ProcessLost, type ProcessNotStarted, type ProcessRun, type ProcessUnfinished, runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, Match, Option, pipe, PlatformError } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { inEngineTurn } from '#src/features/engine-line/api/engine-line.ts';
import { turnSwitch } from '#src/features/engine-line/api/left-engine.ts';
import { CurrentTurn, noteProgram } from '#src/features/engine-line/api/permit-line.ts';
import { dropMarkers, type RunFiles, runFilesOf, writingInto } from '#src/features/engine-runs/api/run-files.ts';
import type { BadEnd } from '#src/features/engine-runs/model/bad-end.ts';
import { EngineRunFailed, EngineRunSignalled, EngineRunTimedOut, EngineRunUnfinished } from '#src/features/engine-runs/model/engine-run-failures.ts';
import type { AttendedRun, EngineRun, ToolRun, UnattendedRun } from '#src/features/engine-runs/model/engine-run.ts';
import { clearEngineOutput } from '#src/shared/api/engine-output.ts';

/**
 * The command of an engine run, its output passed through to the terminal, marked
 * with the turn on the engine line it runs in, where it does ({@link turnSwitch}).
 */
const engineCommand = (
  run: EngineRun,
  turn: Option.Option<{
    readonly name: string;
  }>,
) => {
  const mark = Option.map(turn, ({ name }) => {
    return turnSwitch(name);
  });

  return ChildProcess.make(run.command, [...run.args, ...Option.toArray(mark)], {
    cwd: run.cwd,
    env: run.environment,
    extendEnv: true,
    forceKillAfter: WRITE_GRACE,
    stderr: 'inherit',
    stdin: 'inherit',
    stdout: 'inherit',
  });
};

/**
 * Fails with `EngineRunFailed`, which carries the program's exit
 * code, where an engine run that ended did not end with 0.
 */
const requireZeroExit = (run: EngineRun) => {
  return Effect.fnUntraced(function* ({ exitCode }: ProcessRun) {
    if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return yield* EngineRunFailed.make({
        exitCode,
        message: `${run.title} ended with exit code ${exitCode}`,
      });
    }
  });
};

/**
 * What a signal that ended an engine run says of the cause, after its name: for `SIGKILL`, which no one sends an engine
 * run by hand in the normal course, the likely cause (macOS ends the largest process when the host runs out of memory,
 * and an engine run takes many gigabytes) and what to do; nothing for another signal.
 */
const signalCause = (signal: string) => {
  if (signal !== 'SIGKILL') {
    return '';
  }

  return ', which the system sends to the largest process when it runs out of memory: run it again with no other engine run, build or test beside it';
};

/**
 * The failure of a signal that ended an engine run.
 */
const signalledRun = (run: EngineRun) => {
  return ({ signal }: { readonly signal: string }) => {
    return EngineRunSignalled.make({
      message: `${run.title} ended with the signal ${signal}${signalCause(signal)}.`,
      signal,
    });
  };
};

/**
 * The platform's reason for a failure, in words read from its fields: the operation that failed (`ChildProcess.spawn`),
 * how (the system's tag, or that it refused its arguments), on what path, and the description it gives.
 */
const platformReason = ({ reason }: PlatformError.PlatformError) => {
  const operation = `${reason.module}.${reason.method}`;

  const description = Option.match(Option.fromUndefinedOr(reason.description), {
    onNone: Function.constant(''),
    onSome: (text) => {
      return ` (${text})`;
    },
  });

  return Match.value(reason).pipe(
    Match.tag('BadArgument', () => {
      return `${operation} refused its arguments${description}`;
    }),
    Match.tag('AlreadyExists', 'BadResource', 'Busy', 'DirectoryNotEmpty', 'InvalidData', 'NotFound', 'PermissionDenied', 'TimedOut', 'UnexpectedEof', 'Unknown', 'WouldBlock', 'WriteZero', (systemError) => {
      const target = Option.match(Option.fromUndefinedOr(systemError.pathOrDescriptor), {
        onNone: Function.constant(''),
        onSome: (pathOrDescriptor) => {
          return ` on ${String(pathOrDescriptor)}`;
        },
      });

      return `${operation} failed with ${systemError._tag}${target}${description}`;
    }),
    Match.exhaustive,
  );
};

/**
 * The platform's reason a run could not be started or followed to its end, worded as {@link platformReason} words it.
 * The kit keeps the platform's failure only as the untyped `cause` of `ProcessNotStarted` and `ProcessLost`, so it is
 * read back through `PlatformError.isPlatformError`; a reason that kept none is told in the kit's own words.
 */
const unfinishedReason = ({ cause, message }: ProcessLost | ProcessNotStarted) => {
  return pipe(
    Option.fromUndefinedOr(cause),
    Option.filter(PlatformError.isPlatformError),
    Option.match({
      onNone: Function.constant(message),
      onSome: platformReason,
    }),
  );
};

/**
 * The failure of an engine run that did not run to an exit code within its deadline: `EngineRunSignalled` where a
 * signal ended it, `EngineRunTimedOut` where the deadline passed, `EngineRunUnfinished`, naming the platform's reason,
 * where it could not be started, or where it started and its end could not be observed, so that it may still run.
 */
const unfinishedRun = (run: EngineRun) => {
  return ({ reason }: ProcessUnfinished) => {
    return Match.value(reason).pipe(
      Match.tag('ProcessSignalled', signalledRun(run)),
      Match.tag('ProcessTimedOut', ({ after }) => {
        return EngineRunTimedOut.make({
          message: `${run.title} had not finished after ${Duration.format(after)}, so the run was stopped.`,
        });
      }),
      Match.tag('ProcessLost', (lost) => {
        return EngineRunUnfinished.make({
          message: `${run.title} started, but the run's end could not be observed, so it may still run: ${unfinishedReason(lost)}.`,
        });
      }),
      Match.tag('ProcessNotStarted', (unstarted) => {
        return EngineRunUnfinished.make({
          message: `${run.title} could not be started: ${unfinishedReason(unstarted)}.`,
        });
      }),
      Match.exhaustive,
    );
  };
};

/**
 * Notes that an engine run did not end as it should: whether its program is known not to run any more, as one that
 * never started or that a signal ended. One whose end could not be observed may run still, and so may one that was
 * stopped at its deadline, since the spawner passes over a signal the system refuses.
 */
const noteUnfinished = ({ reason }: ProcessUnfinished) => {
  return Match.value(reason).pipe(
    Match.tag('ProcessSignalled', 'ProcessNotStarted', () => {
      return noteProgram(false);
    }),
    Match.tag('ProcessLost', 'ProcessTimedOut', Function.constant(Effect.void)),
    Match.exhaustive,
  );
};

/**
 * Clears what an earlier run left, before the program and whatever goes on beside it start, so that neither takes an
 * old file for one of this run. Fails with the platform's error where something cannot be cleared.
 */
const clearLeftovers = ({ clears }: EngineRun) => {
  return Effect.forEach(clears, clearEngineOutput, {
    concurrency: 'unbounded',
    discard: true,
  });
};

/**
 * Runs an engine program in the terminal, its output passed through, to its end, noting to the turn it runs in
 * whether it saw that end (`noteProgram`). Fails with `EngineRunFailed`, which carries the program's exit code,
 * where it does not end with 0, with `EngineRunSignalled`, naming the signal, where a signal ends it, with
 * `EngineRunTimedOut` where it still runs at the run's deadline and is stopped, with `EngineRunUnfinished`, naming
 * the platform's reason, where it cannot be started or its end cannot be observed; stopping the command stops the
 * program. It is not exported, so that no caller can leave out the turn or the proof a kind of run needs.
 */
const runProgram = Effect.fnUntraced(function* (run: EngineRun) {
  const currentTurn = yield* CurrentTurn;

  yield* noteProgram(true);

  const ended = yield* runBoundedProcess(engineCommand(run, currentTurn), run.deadline).pipe(Effect.tapError(noteUnfinished), Effect.mapError(unfinishedRun(run)));

  yield* noteProgram(false);
  yield* requireZeroExit(run)(ended);
});

/**
 * Runs a tool of the engine's, which takes no turn, as {@link runProgram} does: an exit with 0 is its success.
 */
export const runTool = Effect.fn('runTool')(function* (run: ToolRun) {
  yield* clearLeftovers(run);
  yield* runProgram(run);
});

/**
 * Runs the engine for the person who ends it, once it is its turn on the host's engine
 * line ({@link inEngineTurn}), as {@link runProgram} does: an exit with 0 is its success.
 */
export const runAttended = Effect.fn('runAttended')(function* (run: AttendedRun) {
  yield* inEngineTurn(run.title, Effect.andThen(clearLeftovers(run), runProgram(run)));
});

/**
 * How an unattended run ended: how it did not exit with 0, where it did not, the
 * log and the result file it was given, and what it is called in a message.
 */
export interface RunEnd {
  readonly badEnd: Option.Option<BadEnd>;
  readonly files: RunFiles;
  readonly title: string;
}

/**
 * What proves that an unattended run succeeded, from how it ended and what it left:
 * succeeds with what the command goes on with, and otherwise fails. A run that exits with
 * 0 may still have failed, and one that does not may have done its work, so it reads both.
 */
type RunProof<Value, Failure, Requirements> = (end: RunEnd) => Effect.Effect<Value, Failure, Requirements>;

/**
 * What is done beside a running engine, given the files the engine writes meanwhile.
 */
type RunCompany<Failure, Requirements> = (files: RunFiles) => Effect.Effect<unknown, Failure, Requirements>;

/**
 * Runs the engine to its end with a log and a result file of its own, whatever it ends with, and its
 * company beside it, which ends with it. Where the company fails first, stops the engine and fails with it.
 */
const endOf = Effect.fnUntraced(function* <Failure, Requirements>(run: UnattendedRun, company: RunCompany<Failure, Requirements>) {
  const files = yield* runFilesOf(run);
  const ended = runProgram(writingInto(run, files)).pipe(Effect.as(Option.none<BadEnd>()), Effect.catchTag(['EngineRunFailed', 'EngineRunSignalled', 'EngineRunTimedOut'], Effect.succeedSome));

  yield* clearLeftovers(run);

  const badEnd = yield* Effect.raceFirst(ended, Effect.andThen(company(files), Effect.never));

  const end: RunEnd = {
    badEnd,
    files,
    title: run.title,
  };

  return end;
});

/**
 * What the proof makes of a run's end. The result file of a run that exited with 0 loses its markers after it, which
 * only the log keeps: not before, since a full disk may leave the file cut off as it is written again.
 */
const provenBy = <Value, Failure, Requirements>(proof: RunProof<Value, Failure, Requirements>) => {
  return (end: RunEnd) => {
    if (Option.isSome(end.badEnd)) {
      return proof(end);
    }

    return Effect.ensuring(proof(end), dropMarkers(end.files.result));
  };
};

/**
 * Runs the engine with nobody at it but its company, and answers what the proof makes of it, all in one turn on the
 * host's engine line, so that no other run writes the same files before they are read: in the turn it is called in,
 * where there is one, as for runs that belong together, and otherwise in its own ({@link inEngineTurn}). Fails as the
 * proof does, and, without asking it, as the company does, which stops the engine, with `EngineRunUnfinished` where the
 * engine did not start or may still run, with `RunFilesUnwritable` where there is no folder for its log, and with the
 * platform's error where an earlier run's results cannot be cleared.
 */
export const runAccompanied = Effect.fn('runAccompanied')(function* <Value, Failure, Requirements, CompanyFailure, CompanyRequirements>(
  run: UnattendedRun,
  company: RunCompany<CompanyFailure, CompanyRequirements>,
  proof: RunProof<Value, Failure, Requirements>,
) {
  const currentTurn = yield* CurrentTurn;
  const proven = Effect.flatMap(endOf(run, company), provenBy(proof));

  if (Option.isSome(currentTurn)) {
    return yield* proven;
  }

  return yield* inEngineTurn(run.title, proven);
});

/**
 * Runs the engine with nobody at it and answers what the proof
 * makes of it, as {@link runAccompanied} does, with no company.
 */
export const runUnattended = <Value, Failure, Requirements>(run: UnattendedRun, proof: RunProof<Value, Failure, Requirements>) => {
  return runAccompanied(run, Function.constant(Effect.void), proof);
};
