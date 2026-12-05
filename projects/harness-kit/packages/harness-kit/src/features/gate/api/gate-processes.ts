import { type ProcessRun, type ProcessSignalled, runProcess, unindent } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, Option, type PlatformError, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { RunFiles } from '#src/features/gate/api/gate-store.ts';
import { GateFailed } from '#src/features/gate/model/gate-failures.ts';
import { GateOutcome, outcomeOfExit, signalNumber } from '#src/features/gate/model/gate-outcome.ts';
import { pidOf } from '#src/features/gate/model/gate-run-id.ts';

/**
 * How long a helper script may take to stop once interrupted.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * How long a gate's command group has, after a TERM, before it is killed: the time limit, an interruption or the
 * runner's stop sends a TERM to the whole group first.
 */
export const STOP_GRACE = Duration.seconds(2);

/**
 * The name `sh` gives the scripts below as `$0`.
 */
const SCRIPT_NAME = 'harness-kit-gate';

/**
 * Prints the process id of the process that started the script: the runner itself.
 */
const PARENT_SCRIPT = 'echo "$PPID"';

/**
 * Defines `signalable TARGET`, which succeeds where a signal 0 reaches the process (or, for `-GROUP`, the group), or is
 * refused for want of permission: a process of another user, or of another user's namespace, lives. Only a process that
 * is not there (ESRCH) fails. The refusal is read in the C locale.
 */
export const SIGNALABLE_FUNCTION = unindent`
  signalable() {
    answer=$(export LC_ALL=C; kill -s 0 -- "$1" 2>&1) && return 0
    case "$answer" in *ermitted*) return 0 ;; esac
    return 1
  }
`;

/**
 * Exits 0 while the process of its first argument or the process group of its second still lives, a process of another
 * user included; an empty argument is not asked about.
 */
export const ALIVE_SCRIPT = unindent`
  ${SIGNALABLE_FUNCTION}
  [ -n "$1" ] && signalable "$1" && exit 0
  [ -n "$2" ] && signalable "-$2" && exit 0
  exit 1
`;

/**
 * Runs a gate's command, the arguments after the first two: writes the script's own process id, which leads the process
 * group the spawner starts it in, to the group file (`$1`, atomically) before the command starts, then runs the command
 * with no standard input and its output in the log (`$2`), and exits as the command did (128+N for a signal N).
 */
const COMMAND_SCRIPT = unindent`
  group=$1
  log=$2
  shift 2
  printf '%s\\n' "$$" > "$group.tmp" && mv "$group.tmp" "$group" || exit 125
  "$@" </dev/null >"$log" 2>&1
`;

/**
 * The exit code of a helper script that answered yes.
 */
const YES = ChildProcessSpawner.ExitCode(0);

/**
 * The exit code and output of a helper script on the given arguments; a script that cannot be run fails with
 * `GateFailed`.
 */
const runScript = (script: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make('sh', ['-c', script, SCRIPT_NAME, ...args], {
      detached: false,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.catchTags({
      PlatformError: (error) => {
        return Effect.fail(
          GateFailed.make({
            message: `harness-kit could not run sh: ${error.message}`,
          }),
        );
      },
      ProcessSignalled: (error) => {
        return Effect.fail(
          GateFailed.make({
            message: `harness-kit's sh was ended by ${error.signal}`,
          }),
        );
      },
    }),
  );
};

/**
 * The process id of the runner, the process this program runs in.
 */
export const runnerPid = Effect.fn('runnerPid')(function* () {
  const run = yield* runScript(PARENT_SCRIPT, []);

  return yield* Effect.fromOption(pidOf(run.stdout)).pipe(
    Effect.mapError(() => {
      return GateFailed.make({
        message: `harness-kit could not read its own process id from sh: ${String.trim(run.stdout)}`,
      });
    }),
  );
});

/**
 * An id as an argument of {@link ALIVE_SCRIPT}: empty when there is none.
 */
const idArgument = (id: Option.Option<number>) => {
  return Option.match(id, {
    onNone: Function.constant(''),
    onSome: (found) => {
      return `${found}`;
    },
  });
};

/**
 * Whether the process with the given id, or the process group with the given id, still lives.
 */
export const isAlive = Effect.fn('isAlive')(function* (pid: Option.Option<number>, group: Option.Option<number>) {
  const run = yield* runScript(ALIVE_SCRIPT, [idArgument(pid), idArgument(group)]);

  return run.exitCode === YES;
});

/**
 * How a gate's command ended, from its shell's run: `exited N`, or `died (signal N)` for 128+N; a shell a signal ended
 * dies of that signal, and one that cannot be started fails with `GateFailed`.
 */
const outcomeOfRun = <Requirements>(run: Effect.Effect<ProcessRun, PlatformError.PlatformError | ProcessSignalled, Requirements>) => {
  return run.pipe(
    Effect.map((ended) => {
      return outcomeOfExit(ended.exitCode);
    }),
    Effect.catchTags({
      PlatformError: (error) => {
        return Effect.fail(
          GateFailed.make({
            message: `harness-kit could not start the gate's command: ${error.message}`,
          }),
        );
      },
      ProcessSignalled: (error) => {
        return Effect.succeed(
          GateOutcome.Died({
            signal: signalNumber(error.signal),
          }),
        );
      },
    }),
  );
};

/**
 * Runs a gate's command in the given folder, in a process group of its own, until it ends, and returns how it ended.
 * The group's id is in the run's group file before the command starts. Interrupting the run (its time limit, the
 * runner's stop) sends a TERM to the whole group, then a KILL after {@link STOP_GRACE}; once the command ends, a child it
 * left running in its group is stopped the same way.
 */
export const runCommand = (command: readonly string[], files: RunFiles, cwd: string) => {
  const shell = ChildProcess.make('sh', ['-c', COMMAND_SCRIPT, SCRIPT_NAME, files.group, files.log, ...command], {
    cwd,
    detached: true,
    forceKillAfter: STOP_GRACE,
    stderr: 'ignore',
    stdin: 'ignore',
    stdout: 'ignore',
  });

  return shell.pipe(runProcess, outcomeOfRun);
};
