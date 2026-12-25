import { Array, Clock, type Duration, Effect, Function, Match, Option, PlatformError, Predicate, type Redacted, Ref, Sink, Stream, String } from 'effect';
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
const standInHandle = (exit: StandInExit, output: StandInOutput, running: boolean) => {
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
 * A byte stream of a text, empty for empty text.
 */
const streamOf = (text: string) => {
  if (String.isEmpty(text)) {
    return Stream.empty;
  }

  return Stream.make(new TextEncoder().encode(text));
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
 * A spawner whose processes never write and never exit.
 */
export const hangingSpawner = standInSpawner(lastingExit(Effect.never), Stream.never);

/**
 * A spawn that cannot start a program: it fails as Node's does for a program that is not there, before anything runs.
 */
const notStarted = Effect.failSync(() => {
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
const LOST_EXIT: StandInExit = {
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

/**
 * A process a scripted spawner started: its command line as one string (`npm stage publish …`), the folder it ran in,
 * the variables it was given, the reading of the monotonic clock (`Clock.monotonicTimeNanos`) it started at, which only
 * another process's reading compares with, and whether it shared the terminal (`stdin`, `stdout` and `stderr`
 * inherited).
 */
export interface StartedProcess {
  readonly at: bigint;
  readonly cwd: Option.Option<string>;
  /**
   * The variables the command set for the process, `undefined` for one it removes, and whether they extend the
   * inherited environment rather than replace it.
   */
  readonly env: {
    readonly extends: boolean;
    readonly variables: { readonly [Name in string]: Redacted.Redacted | string | undefined };
  };
  /**
   * The grace the command gives the process to end once stopped before it is killed (its `forceKillAfter` option),
   * `undefined` where it sets none, and for a pipeline.
   */
  readonly forceKillAfter: Duration.Input | undefined;
  readonly inheritsTerminal: boolean;
  readonly line: string;
}

/**
 * How a scripted process ends: its exit code and what it wrote; a signal ends it where one is given, one that hangs
 * never ends, one that is lost starts but its exit is never observed, and one that cannot be started fails its spawn.
 */
export interface ProcessAnswer {
  readonly exitCode: number;
  readonly hangs?: boolean;
  readonly lost?: boolean;
  readonly signal?: ChildProcess.Signal;
  readonly stderr: string;
  readonly stdout: string;
  readonly unstartable?: boolean;
}

/**
 * A process ended by a signal, as the runner's out-of-memory killer or a cancelled job ends one.
 */
export const signalled = (signal: ChildProcess.Signal): ProcessAnswer => {
  return {
    exitCode: 1,
    signal,
    stderr: '',
    stdout: '',
  };
};

/**
 * A process that never ends.
 */
export const HANGING: ProcessAnswer = {
  exitCode: 0,
  hangs: true,
  stderr: '',
  stdout: '',
};

/**
 * A process the platform loses: it starts, but its exit is never observed.
 */
export const LOST: ProcessAnswer = {
  exitCode: 0,
  lost: true,
  stderr: '',
  stdout: '',
};

/**
 * A process that cannot be started: its spawn fails as Node's does for a program that is not there.
 */
export const UNSTARTABLE: ProcessAnswer = {
  exitCode: 0,
  stderr: '',
  stdout: '',
  unstartable: true,
};

/**
 * A process that succeeds, printing the given text.
 */
export const printing = (stdout: string): ProcessAnswer => {
  return {
    exitCode: 0,
    stderr: '',
    stdout,
  };
};

/**
 * A process that fails with exit code 1, printing the given text to standard error.
 */
export const failing = (stderr: string): ProcessAnswer => {
  return {
    exitCode: 1,
    stderr,
    stdout: '',
  };
};

/**
 * What a pipeline started at a time: it has no command line, folder, environment or grace of its own.
 */
const startedPipeline = (at: bigint): StartedProcess => {
  return {
    at,
    cwd: Option.none(),
    env: {
      extends: false,
      variables: {},
    },
    forceKillAfter: undefined,
    inheritsTerminal: false,
    line: '',
  };
};

/**
 * What a command started at a time: its command line, none for a pipeline, the folder it ran in and whether it shares
 * the terminal.
 */
const startedOf = (command: ChildProcess.Command, at: bigint): StartedProcess => {
  return Match.value(command).pipe(
    Match.tag('StandardCommand', (standard): StartedProcess => {
      const cwd: unknown = standard.options.cwd;

      return {
        at,
        cwd: Option.liftPredicate(cwd, Predicate.isString),
        env: {
          extends: standard.options.extendEnv === true,
          variables: standard.options.env ?? {},
        },
        forceKillAfter: standard.options.forceKillAfter,
        inheritsTerminal: standard.options.stdin === 'inherit' && standard.options.stdout === 'inherit' && standard.options.stderr === 'inherit',
        line: Array.join(Array.map([standard.command, ...standard.args], String.String), ' '),
      };
    }),
    Match.orElse(Function.constant(startedPipeline(at))),
  );
};

/**
 * How a scripted process ends, as a stand-in exit: never where it hangs, unobserved where it is lost, by its signal
 * where one ends it, else with its exit code.
 */
const exitOf = (answer: ProcessAnswer): StandInExit => {
  if (answer.hangs === true) {
    return lastingExit(Effect.never);
  }

  if (answer.lost === true) {
    return LOST_EXIT;
  }

  if (Predicate.isUndefined(answer.signal)) {
    return exitedWith(ChildProcessSpawner.ExitCode(answer.exitCode));
  }

  return signalledExit(answer.signal);
};

/**
 * The handle of a process that has ended as the answer says (one that hangs still runs).
 */
const endedHandle = (answer: ProcessAnswer) => {
  return standInHandle(
    exitOf(answer),
    {
      all: streamOf(String.concat(answer.stdout, answer.stderr)),
      stderr: streamOf(answer.stderr),
      stdout: streamOf(answer.stdout),
    },
    answer.hangs === true || answer.lost === true,
  );
};

/**
 * A spawner that starts no process: it records each command it is given in `started` and ends it as `answer` says for
 * its command line.
 */
export const scriptedSpawner = (started: Ref.Ref<readonly StartedProcess[]>, answer: (line: string) => ProcessAnswer) => {
  return ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command) {
      const at = yield* Clock.monotonicTimeNanos;
      const process = startedOf(command, at);

      yield* Ref.update(started, Array.append(process));

      const scripted = answer(process.line);

      if (scripted.unstartable === true) {
        return yield* notStarted;
      }

      return endedHandle(scripted);
    }),
  );
};
