import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Function, Match, Option, pipe, Schema, String } from 'effect';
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
 * Runs a command line (`npm …`, or `git …` where packing reads the commit) in a folder to its end; a command that
 * cannot run fails with the fix to install the tool.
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
      onFailure: (error) => {
        return NpmCommandFailed.make({
          fix: `Install ${command} on the runner, then rerun the job.`,
          message: `\`${Array.join(line, ' ')}\` could not run: ${error.message}.`,
        });
      },
      onSuccess: endedRun,
    }),
  );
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
    retryTransient('NpmUnavailable'),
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
