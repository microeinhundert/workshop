import { Array, Clock, type Duration, Effect, Function, Match, Option, Predicate, type Redacted, Ref, Stream, String } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

import { exitedWith, lastingExit, signalledExit, type StandInExit } from '#src/shared/lib/process-exits.ts';
import { LOST_EXIT, notStarted, standInHandle } from '#src/shared/lib/stand-in-spawners.ts';

/**
 * A process a scripted spawner started: its command line as one string (`npm stage publish …`),
 * the folder it ran in, the variables it was given, the reading of the monotonic clock
 * (`Clock.monotonicTimeNanos`) it started at, which only another process's reading compares
 * with, and whether it shared the terminal (`stdin`, `stdout` and `stderr` inherited).
 */
export interface StartedProcess {
  readonly at: bigint;
  readonly cwd: Option.Option<string>;
  /**
   * The variables the command set for the process, `undefined` for one it removes,
   * and whether they extend the inherited environment rather than replace it.
   */
  readonly env: {
    readonly extends: boolean;
    readonly variables: { readonly [Name in string]: Redacted.Redacted | string | undefined };
  };
  /**
   * The grace the command gives the process to end once stopped before it is killed
   * (its `forceKillAfter` option), `undefined` where it sets none, and for a pipeline.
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
 * What a command started at a time: its command line, none for a
 * pipeline, the folder it ran in and whether it shares the terminal.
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
 * A byte stream of a text, empty for empty text.
 */
const streamOf = (text: string) => {
  if (String.isEmpty(text)) {
    return Stream.empty;
  }

  return Stream.make(new TextEncoder().encode(text));
};

/**
 * How a scripted process ends, as a stand-in exit: never where it hangs, unobserved
 * where it is lost, by its signal where one ends it, else with its exit code.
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
 * A spawner that starts no process: it records each command it is given
 * in `started` and ends it as `answer` says for its command line.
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
