import { ProcessSignalled, runProcess } from '@microeinhundert/effect-kit';
import { Array, Cause, Duration, Effect, Function, Match, Option, pipe, Schema, String } from 'effect';
import type { PlatformError } from 'effect/PlatformError';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { retryTransient, TRANSIENT_TRIES } from '#src/shared/api/transient-retry.ts';
import { NpmCommandFailed, NpmUnavailable } from '#src/shared/model/npm-failures.ts';
import { requireNpmFloor } from '#src/shared/model/npm-floor.ts';
import { npmCodeClass, npmErrorCode } from '#src/shared/model/platform-failure-class.ts';

/**
 * How long an npm command may take before it is stopped: packing or staging a package takes seconds.
 */
const NPM_TIMEOUT = Duration.minutes(5);

/**
 * How long a stopped npm command has to end before it is killed.
 */
const NPM_GRACE = Duration.seconds(5);

/**
 * The process spawner the npm command line runs on.
 */
export type Spawner = ChildProcessSpawner.ChildProcessSpawner['Service'];

/**
 * How an npm command ended: its exit code, what it printed, and the error code npm named, if any.
 */
export interface NpmRun {
  readonly code: Option.Option<string>;
  readonly exitCode: ChildProcessSpawner.ExitCode;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * Whether an npm command succeeded.
 */
export const succeeded = (run: NpmRun) => {
  return run.exitCode === ChildProcessSpawner.ExitCode(0);
};

/**
 * The options of a command run in a folder, none for one run where the process is.
 */
const inFolder = (cwd: Option.Option<string>) => {
  return Option.match(cwd, {
    onNone: Function.constant({}),
    onSome: (folder) => {
      return {
        cwd: folder,
      };
    },
  });
};

/**
 * How a process ended: its exit code and what it printed.
 */
interface EndedProcess {
  readonly exitCode: ChildProcessSpawner.ExitCode;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * How a command that ran ended, with the error code npm named.
 */
const endedRun = (run: EndedProcess): NpmRun => {
  return {
    code: npmErrorCode(pipe(run.stdout, String.concat('\n'), String.concat(run.stderr))),
    exitCode: run.exitCode,
    stderr: run.stderr,
    stdout: run.stdout,
  };
};

/**
 * The failure of a command that did not run to its end: one that has not ended within {@link NPM_TIMEOUT} or that a
 * signal ended (the runner out of memory, a cancelled job) needs a rerun; one that could not start needs the tool.
 */
const unfinished = (line: readonly [string, ...string[]]) => {
  const shown = `\`${Array.join(line, ' ')}\``;

  return (error: Cause.TimeoutError | PlatformError | ProcessSignalled) => {
    if (Cause.isTimeoutError(error)) {
      return NpmCommandFailed.make({
        fix: 'Rerun the job; should the command keep hanging, run it by hand to see what it waits for.',
        message: `${shown} had not ended after ${Duration.toMinutes(NPM_TIMEOUT)} minutes, so release-kit stopped it.`,
      });
    }

    if (Schema.is(ProcessSignalled)(error)) {
      return NpmCommandFailed.make({
        fix: 'Rerun the job; should the runner keep ending it, give the job more memory.',
        message: `${shown} was ended by ${error.signal}.`,
      });
    }

    return NpmCommandFailed.make({
      fix: `Install ${Array.headNonEmpty(line)} on the runner, then rerun the job.`,
      message: `${shown} could not run: ${error.message}.`,
    });
  };
};

/**
 * Runs a command line (`npm …`, or `git …` where packing reads the commit) in a folder to its end; a command that does
 * not run to its end fails as {@link unfinished} says.
 */
export const runCommand = (spawner: Spawner, line: readonly [string, ...string[]], cwd: Option.Option<string>) => {
  const command = Array.headNonEmpty(line);

  return runProcess(
    ChildProcess.make(command, Array.tailNonEmpty(line), {
      ...inFolder(cwd),
      forceKillAfter: NPM_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(NPM_TIMEOUT),
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    Effect.mapBoth({
      onFailure: unfinished(line),
      onSuccess: endedRun,
    }),
  );
};

/**
 * How an npm command run in the person's terminal ended (`stdin`, `stdout` and `stderr` shared): its exit status, read
 * rather than its exit code, which Node fails with a `PlatformError` where a signal ended the process; one that could
 * not start needs the tool.
 */
const terminalStatus = Effect.fnUntraced(
  function* (spawner: Spawner, line: readonly [string, ...string[]]) {
    const handle = yield* spawner.spawn(
      ChildProcess.make(Array.headNonEmpty(line), Array.tailNonEmpty(line), {
        forceKillAfter: NPM_GRACE,
        stderr: 'inherit',
        stdin: 'inherit',
        stdout: 'inherit',
      }),
    );

    return yield* handle.exitStatus;
  },
  Effect.scoped,
  (effect, _spawner, line) => {
    return Effect.mapError(effect, (error) => {
      return NpmCommandFailed.make({
        fix: `Install ${Array.headNonEmpty(line)}, then run the command again.`,
        message: `\`${Array.join(line, ' ')}\` could not run: ${error.message}.`,
      });
    });
  },
);

/**
 * The run of a terminal command that exited, or the rerun failure of one a signal ended (the person pressing Ctrl-C,
 * the machine out of memory).
 */
const terminalRun = (line: readonly [string, ...string[]]) => {
  return Match.type<ChildProcessSpawner.ExitStatus>().pipe(
    Match.tagsExhaustive({
      Exited: ({ code }) => {
        const run: NpmRun = {
          code: Option.none(),
          exitCode: code,
          stderr: '',
          stdout: '',
        };

        return Effect.succeed(run);
      },
      Signaled: ({ signal }) => {
        return Effect.fail(
          NpmCommandFailed.make({
            fix: 'Run the command again.',
            message: `\`${Array.join(line, ' ')}\` was ended by ${signal} before it finished.`,
          }),
        );
      },
    }),
  );
};

/**
 * Runs an npm command in the person's terminal (`stdin`, `stdout` and `stderr` shared), for a command that
 * asks them something, such as `npm stage approve` and its 2FA (a web-auth link or a one-time password): it runs
 * as long as the person takes, and npm's own words reach them on the terminal rather than in the answer.
 */
export const runInTerminal = (spawner: Spawner, line: readonly [string, ...string[]]) => {
  return Effect.flatMap(terminalStatus(spawner, line), terminalRun(line));
};

/**
 * Checks once that the installed npm is the floor's or later (`npm --version`).
 */
export const checkNpmFloor = Effect.fnUntraced(function* (spawner: Spawner) {
  const run = yield* runCommand(spawner, ['npm', '--version'], Option.none());

  return yield* Effect.fromResult(requireNpmFloor(run.stdout));
});

/**
 * The failure of an npm command that failed: transient where the registry cannot answer now, actionable with the
 * given fix otherwise.
 */
export const failedRun = (doing: string, run: NpmRun, fix: string) => {
  const named = pipe(
    run.code,
    Option.match({
      onNone: Function.constant(''),
      onSome: (code) => {
        return ` (${code})`;
      },
    }),
  );

  const message = `npm failed ${doing}${named}: ${String.trim(run.stderr)}`;
  const failureClass = npmCodeClass(run.code);

  return Match.value(failureClass).pipe(
    Match.when('transient', () => {
      return NpmUnavailable.make({
        message,
      });
    }),
    Match.orElse(() => {
      return NpmCommandFailed.make({
        fix,
        message,
      });
    }),
  );
};

/**
 * Retries an npm operation while the registry cannot answer now, on the bounded transient schedule, then fails as one
 * that needs a rerun.
 */
export const retryingNpm = <Value, Failure>(effect: Effect.Effect<Value, Failure | NpmUnavailable>) => {
  return effect.pipe(
    retryTransient(NpmUnavailable),
    Effect.catchIf(Schema.is(NpmUnavailable), (failure) => {
      return Effect.fail(
        NpmCommandFailed.make({
          fix: 'Rerun the job once the registry answers again.',
          message: `${failure.message}; the registry still did not answer after ${TRANSIENT_TRIES} tries.`,
        }),
      );
    }),
  );
};

/**
 * The fix of an npm command refused for its credentials.
 */
export const CREDENTIALS_FIX = "Give the job npm credentials: a trusted publisher for this workflow on npmjs.com with the job's `id-token: write`, or a token in `NODE_AUTH_TOKEN`.";
