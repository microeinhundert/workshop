import { type ProcessLost, type ProcessNotStarted, type ProcessRun, type ProcessUnfinished, runBoundedProcess, runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, Match, Option, pipe, PlatformError } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { EngineRunFailed, EngineRunSignalled, EngineRunTimedOut, EngineRunUnfinished } from '#src/shared/model/stage-failures.ts';

/**
 * The command of an engine run, its output passed through to the terminal.
 */
const engineCommand = (run: EngineRun) => {
  return ChildProcess.make(run.command, run.args, {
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
 * The process id of an engine run that ended, failing with `EngineRunFailed`, which carries the program's exit code,
 * where it did not end with 0.
 */
const endedRun = (run: EngineRun) => {
  return Effect.fnUntraced(function* ({ exitCode, pid }: ProcessRun) {
    if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return yield* EngineRunFailed.make({
        exitCode,
        message: `${run.title} ended with exit code ${exitCode}`,
      });
    }

    return pid;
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
      message: `${run.title} was ended by ${signal}${signalCause(signal)}.`,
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
          return ` on ${globalThis.String(pathOrDescriptor)}`;
        },
      });

      return `${operation} failed with ${systemError._tag}${target}${description}`;
    }),
    Match.exhaustive,
  );
};

/**
 * The failure of an engine run the platform could not start or follow to its end, naming the run and the platform's
 * reason.
 */
const unobservedRun = (run: EngineRun) => {
  return (reason: string) => {
    return EngineRunUnfinished.make({
      message: `${run.title} could not be run, or its end could not be observed: ${reason}.`,
    });
  };
};

/**
 * Runs an engine program in the terminal, its output passed through, to its end. Fails with `EngineRunFailed`, which
 * carries the program's exit code, where it does not end with 0, with `EngineRunSignalled`, naming the signal, where a
 * signal ends it, and with `EngineRunUnfinished`, naming the platform's reason, where it cannot be started or its end
 * cannot be observed; stopping the command stops the program. Answers the program's process id, which names the result
 * file of an agent-mode run.
 */
export const runEngine = Effect.fn('runEngine')(function* (run: EngineRun) {
  const ended = yield* runProcess(engineCommand(run)).pipe(
    Effect.catchTags({
      PlatformError: (error) => {
        return Effect.fail(unobservedRun(run)(platformReason(error)));
      },
      ProcessSignalled: (signalled) => {
        return Effect.fail(signalledRun(run)(signalled));
      },
    }),
  );

  return yield* endedRun(run)(ended);
});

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
 * signal ended it, `EngineRunTimedOut` where the deadline passed, `EngineRunUnfinished` where it could not be started
 * or its end could not be observed, worded as {@link runEngine} words it.
 */
const unfinishedRun = (run: EngineRun) => {
  return ({ reason }: ProcessUnfinished) => {
    return Match.value(reason).pipe(
      Match.tag('ProcessSignalled', signalledRun(run)),
      Match.tag('ProcessTimedOut', ({ after }) => {
        return EngineRunTimedOut.make({
          message: `${run.title} had not finished after ${Duration.format(after)}, and was stopped.`,
        });
      }),
      Match.tag('ProcessLost', 'ProcessNotStarted', (unstarted) => {
        return unobservedRun(run)(unfinishedReason(unstarted));
      }),
      Match.exhaustive,
    );
  };
};

/**
 * Runs an engine program as {@link runEngine} does, for a program that has no deadline of its own (the build tool,
 * where the engine's agent mode bounds the editor's runs): one still running at the deadline is stopped, and fails with
 * `EngineRunTimedOut`; one that cannot be started fails with `EngineRunUnfinished`.
 */
export const runEngineWithin = Effect.fn('runEngineWithin')(function* (run: EngineRun, deadline: Duration.Duration) {
  const ended = yield* runBoundedProcess(engineCommand(run), deadline).pipe(Effect.mapError(unfinishedRun(run)));

  return yield* endedRun(run)(ended);
});
