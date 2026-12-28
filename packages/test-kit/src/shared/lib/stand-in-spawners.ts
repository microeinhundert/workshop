import { Array, type Duration, Effect, Function, Match, PlatformError, Ref, Sink, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { exitedWith, lastingExit, signalledExit, type StandInExit } from '#src/shared/lib/process-exits.ts';

/**
 * What a stand-in process writes: its standard output, its standard error and the two interleaved, which a process that
 * prints one text to both gives each.
 */
interface StandInOutput {
  readonly all: Stream.Stream<Uint8Array, PlatformError.PlatformError>;
  readonly stderr: Stream.Stream<Uint8Array, PlatformError.PlatformError>;
  readonly stdout: Stream.Stream<Uint8Array, PlatformError.PlatformError>;
}

/**
 * The handle of a process that starts no program: it writes what `output` holds and ends as `exit` says, and reports
 * itself as running while its exit is not observable yet.
 */
export const standInHandle = (exit: StandInExit, output: StandInOutput, running: boolean) => {
  return ChildProcessSpawner.makeHandle({
    all: output.all,
    ...exit,
    getInputFd: Function.constant(Sink.drain),
    getOutputFd: Function.constant(output.stdout),
    isRunning: Effect.succeed(running),
    kill: Function.constant(Effect.void),
    pid: ChildProcessSpawner.ProcessId(1),
    stderr: output.stderr,
    stdin: Sink.drain,
    stdout: output.stdout,
    unref: Effect.succeed(Effect.void),
  });
};

/**
 * A spawner whose every process writes the given output to standard output and standard error alike and ends as the
 * given exit says; each spawn first runs `spawned`. Where a process never ends (`lastingExit`) or ends in a way
 * no spawner here has, this is the way to script it.
 */
export const standInSpawner = (exit: StandInExit, output: Stream.Stream<Uint8Array, PlatformError.PlatformError> = Stream.empty, spawned: Effect.Effect<unknown> = Effect.void) => {
  return ChildProcessSpawner.make(() => {
    return Effect.as(
      spawned,
      standInHandle(
        exit,
        {
          all: output,
          stderr: output,
          stdout: output,
        },
        true,
      ),
    );
  });
};

/**
 * A spawner whose processes never write and never exit; each spawn first runs `spawned`, such as the signal that the
 * process has started (`startSignal`).
 */
export const hangingSpawnerAfter = (spawned: Effect.Effect<unknown>) => {
  return standInSpawner(lastingExit(Effect.never), Stream.never, spawned);
};

/**
 * A spawner whose processes never write and never exit.
 */
export const hangingSpawner = hangingSpawnerAfter(Effect.void);

/**
 * A spawn that cannot start a program: it fails as Node's does for a program that is not there, before anything runs.
 */
export const notStarted = Effect.failSync(() => {
  return PlatformError.systemError({
    _tag: 'NotFound',
    method: 'spawn',
    module: 'ChildProcess',
  });
});

/**
 * A spawner that cannot start a process: its spawn fails as Node's does for a program that is not there, before
 * anything runs.
 */
export const unspawnableSpawner = ChildProcessSpawner.make(Function.constant(notStarted));

/**
 * A look at the exit of a process the platform lost.
 */
const lostChild = Effect.failSync(() => {
  return PlatformError.systemError({
    _tag: 'Unknown',
    description: 'the child was lost',
    method: 'exitCode',
    module: 'ChildProcess',
  });
});

/**
 * The exit of a process the platform lost: it started, but neither its exit code nor its exit status can be observed.
 */
export const LOST_EXIT: StandInExit = {
  exitCode: lostChild,
  exitStatus: lostChild,
};

/**
 * A spawner whose processes start, but whose exit is never observed, as where the platform loses the child.
 */
export const lostSpawner = standInSpawner(LOST_EXIT);

/**
 * Wraps the spawner in the context of an effect so that `sh` cannot be started, as where no shell is on the path: every
 * other command runs for real. Only a command that is `sh` itself is screened: a piped command is not, since the Node
 * spawner spawns each of its stages itself, so a pipe with `sh` as a stage still starts it.
 */
export const withoutShell = Effect.updateService(ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
  return ChildProcessSpawner.make((command) => {
    if (ChildProcess.isStandardCommand(command) && command.command === 'sh') {
      return unspawnableSpawner.spawn(command);
    }

    return spawner.spawn(command);
  });
});

/**
 * A spawner whose processes write nothing and pause for the given time on the test clock before they hang: a test
 * interrupts its caller during that pause, once the process runs.
 */
export const pausingSpawner = (pause: Duration.Duration) => {
  return pause.pipe(Effect.sleep, Effect.andThen(Effect.never), lastingExit, (exit) => {
    return standInSpawner(exit);
  });
};

/**
 * A spawner whose processes write nothing and are ended by `SIGKILL`.
 */
export const signalledSpawner = standInSpawner(signalledExit('SIGKILL'));

/**
 * A spawner whose processes print the given text to standard output, and standard error, and exit with code 0.
 */
export const printingSpawner = (text: string) => {
  return standInSpawner(exitedWith(ChildProcessSpawner.ExitCode(0)), Stream.encodeText(Stream.make(text)));
};

/**
 * The spawner in context, wrapped to record each command it spawns as its program and arguments joined with spaces: the
 * spawner, and what it recorded so far.
 */
export const recordingSpawner = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const recorded = yield* Ref.make<readonly string[]>([]);

  const recording = ChildProcessSpawner.make((command) => {
    const line = Match.value(command).pipe(
      Match.tag('StandardCommand', (standard) => {
        return Array.join(Array.map([standard.command, ...standard.args], String.String), ' ');
      }),
      Match.orElse((other) => {
        return other._tag;
      }),
    );

    return Effect.andThen(Ref.update(recorded, Array.append(line)), childProcessSpawner.spawn(command));
  });

  return {
    spawned: Ref.get(recorded),
    spawner: recording,
  };
});

/**
 * A spawner whose processes print nothing and exit with code 0 at once, wrapped to record each command it spawns as its
 * program and arguments joined with spaces: the spawner, and what it recorded so far. Nothing really runs, so a test
 * that only asks which commands a start spawned never waits for a process.
 */
export const recordingStandIn = recordingSpawner.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner('')));
