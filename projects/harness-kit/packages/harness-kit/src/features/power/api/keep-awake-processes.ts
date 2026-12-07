import { runProcess, unindent } from '@microeinhundert/effect-kit';
import { Array, Context, Duration, Effect, Layer, Option, pipe, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { KeepAwakeCommand, ProcessInfo } from '#src/features/power/model/keep-awake.ts';
import { KeepAwakeFailed } from '#src/features/power/model/power-failures.ts';
import { DigitsNumberSchema } from '#src/shared/model/digits-number.ts';
import { PidSchema } from '#src/shared/model/pid.ts';

/**
 * A keep-awake process the kit started: its PID and the time the operating system started it.
 */
export interface StartedProcess {
  readonly pid: number;
  readonly started: string;
}

/**
 * How long a helper process may take to stop once interrupted.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * The name `sh` gives the scripts below as `$0`.
 */
const SCRIPT_NAME = 'harness-kit-keep-awake';

/**
 * Starts the command of its arguments in the background and prints its PID; exits 3 when the program is not installed.
 * The command is detached from the hook's standard streams and from hang-ups (`nohup`), and from the hook's process
 * group too, so it outlives the hook and whatever stops the hook's process group: where `setsid` is installed (Linux),
 * in a session of its own, elsewhere (macOS has no `setsid`) in a process group of its own, which the job control of
 * `set -m` gives every background job.
 */
const START_SCRIPT = unindent`
  command -v "$1" >/dev/null 2>&1 || exit 3
  if command -v setsid >/dev/null 2>&1; then
    setsid nohup "$@" </dev/null >/dev/null 2>&1 &
  else
    set -m 2>/dev/null
    nohup "$@" </dev/null >/dev/null 2>&1 &
  fi
  echo "$!"
`;

/**
 * The exit code of {@link START_SCRIPT} for a program that is not installed.
 */
const NOT_INSTALLED = ChildProcessSpawner.ExitCode(3);

/**
 * Prints the start time of the process with the PID of its argument, then its whole command line; fails when no
 * process has the PID.
 */
const INSPECT_SCRIPT = 'ps -o lstart= -p "$1" && ps -ww -o args= -p "$1"';

/**
 * Ends the process with the PID of its argument: a TERM, up to a second for it to end (a zombie, which no parent has
 * reaped yet, has ended), then a KILL. A process that is already gone is no failure.
 */
const STOP_SCRIPT = unindent`
  kill -TERM "$1" 2>/dev/null || exit 0
  waited=0
  while [ "$waited" -lt 10 ]; do
    state=$(ps -o stat= -p "$1") || exit 0
    case "$state" in *Z*) exit 0 ;; esac
    sleep 0.1
    waited=$((waited + 1))
  done
  kill -KILL "$1" 2>/dev/null
  exit 0
`;

/**
 * Reads the PID the start script printed: the digits of a {@link PidSchema} process id.
 */
const decodePid = Schema.decodeUnknownEffect(DigitsNumberSchema.pipe(Schema.decodeTo(PidSchema)));

/**
 * The exit code and output of one of the scripts above on the given arguments. Its process is not detached, so a
 * process it leaves in the background is not in a process group the spawner stops when the script ends.
 */
const runScript = (step: string, script: string, args: readonly string[]) => {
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
          KeepAwakeFailed.make({
            message: `The keep-awake ${step} could not run: ${error.message}`,
          }),
        );
      },
      ProcessSignalled: (error) => {
        return Effect.fail(
          KeepAwakeFailed.make({
            message: `The keep-awake ${step} was ended by ${error.signal}`,
          }),
        );
      },
    }),
  );
};

/**
 * The start time and command line of the process with the given PID; none when no process has it.
 */
const inspect = Effect.fnUntraced(function* (pid: number) {
  const run = yield* runScript('check', INSPECT_SCRIPT, [`${pid}`]);
  const lines = pipe(run.stdout, String.trim, String.split('\n'), Array.map(String.trim));

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Option.none<ProcessInfo>();
  }

  return Option.all({
    commandLine: Array.get(lines, 1),
    started: Array.get(lines, 0),
  });
});

/**
 * Ends the process with the given PID.
 */
const stop = Effect.fnUntraced(function* (pid: number) {
  yield* runScript('stop', STOP_SCRIPT, [`${pid}`]);
});

/**
 * Runs an effect with the interruptibility it had outside an `uninterruptibleMask`.
 */
type Restore = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => Effect.Effect<Success, Failure, Requirements>;

/**
 * The steps of {@link start} inside its mask: once the PID is known, every later step that fails or is interrupted
 * stops the process again, so no process is left that the caller never got.
 */
const startMasked = Effect.fnUntraced(function* (restore: Restore, command: KeepAwakeCommand) {
  const run = yield* restore(runScript('start', START_SCRIPT, command));

  if (run.exitCode === NOT_INSTALLED) {
    return Option.none<StartedProcess>();
  }

  const pid = yield* decodePid(String.trim(run.stdout)).pipe(
    Effect.mapError((cause) => {
      return KeepAwakeFailed.make({
        cause,
        message: `The keep-awake start printed no PID (exit ${run.exitCode}): ${run.stderr}`,
      });
    }),
  );

  const info = yield* restore(inspect(pid)).pipe(
    Effect.onError(() => {
      return Effect.ignore(stop(pid));
    }),
  );

  return Option.map(info, (process): StartedProcess => {
    return {
      pid,
      started: process.started,
    };
  });
});

/**
 * Starts the keep-awake command in the background and returns its PID and start time; none when its program is not
 * installed or it ended at once. A started process whose start time cannot be read is stopped again.
 */
const start = (command: KeepAwakeCommand) => {
  return Effect.uninterruptibleMask((restore) => {
    return startMasked(restore, command);
  });
};

/**
 * The keep-awake processes on the spawner the layer is built with.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  return {
    inspect: (pid: number) => {
      return Effect.provideService(inspect(pid), ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
    },
    start: (command: KeepAwakeCommand) => {
      return Effect.provideService(start(command), ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
    },
    stop: (pid: number) => {
      return Effect.provideService(stop(pid), ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
    },
  };
});

/**
 * The operating system's processes as the keep-awake Policy uses them: `start` runs a keep-awake command in the
 * background, where it outlives the hook (through `nohup`), `inspect` shows the start time and command line of a PID
 * (`ps`), and `stop` ends a process (`kill`, then `kill -KILL` after a second). Tests give a stand-in with
 * `KeepAwakeProcesses.of`, so no test holds a machine awake.
 */
export class KeepAwakeProcesses extends Context.Service<KeepAwakeProcesses>()('@microeinhundert/harness-kit/features/power/api/keep-awake-processes/KeepAwakeProcesses', {
  make,
}) {
  /**
   * The processes of the spawner the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
