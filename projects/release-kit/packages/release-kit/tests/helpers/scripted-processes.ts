import { Array, Clock, Data, Effect, Function, Match, Option, PlatformError, Predicate, type Redacted, Ref, Sink, Stream, String } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * A process a scripted spawner started: its command line as one string (`npm stage publish …`), the folder it ran in,
 * the variables it was given,
 * the clock's time it started at (in milliseconds) and whether it shared the terminal (`stdin`, `stdout` and `stderr`
 * inherited).
 */
export interface StartedProcess {
  readonly at: number;
  readonly cwd: Option.Option<string>;
  /**
   * The variables the command set for the process, `undefined` for one it removes, and whether they extend the
   * inherited environment rather than replace it.
   */
  readonly env: {
    readonly extends: boolean;
    readonly variables: { readonly [Name in string]: Redacted.Redacted | string | undefined };
  };
  readonly inheritsTerminal: boolean;
  readonly line: string;
}

/**
 * How a scripted process ends: its exit code and what it wrote; a signal ends it where one is given, and one that hangs
 * never ends.
 */
export interface ProcessAnswer {
  readonly exitCode: number;
  readonly hangs?: boolean;
  readonly signal?: ChildProcess.Signal;
  readonly stderr: string;
  readonly stdout: string;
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
 * What a command started at a time: its command line, none for a pipeline, the folder it ran in and whether it shares
 * the terminal.
 */
const startedOf = (command: ChildProcess.Command, at: number): StartedProcess => {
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
        inheritsTerminal: standard.options.stdin === 'inherit' && standard.options.stdout === 'inherit' && standard.options.stderr === 'inherit',
        line: Array.join(Array.map([standard.command, ...standard.args], globalThis.String), ' '),
      };
    }),
    Match.orElse(
      Function.constant<StartedProcess>({
        at,
        cwd: Option.none(),
        env: {
          extends: false,
          variables: {},
        },
        inheritsTerminal: false,
        line: '',
      }),
    ),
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
 * The exit code a scripted process reports: as Node's handle does, it fails with a `PlatformError` where a signal ended
 * the process, since there is no code to read.
 */
const exitCodeOf = (answer: ProcessAnswer) => {
  if (Predicate.isUndefined(answer.signal)) {
    return Effect.succeed(ChildProcessSpawner.ExitCode(answer.exitCode));
  }

  return Effect.fail(
    PlatformError.systemError({
      _tag: 'Unknown',
      description: `Process interrupted due to receipt of signal: '${answer.signal}'`,
      method: 'exitCode',
      module: 'ChildProcess',
    }),
  );
};

/**
 * The handle of a process that has ended as the answer says.
 */
const endedHandle = (answer: ProcessAnswer) => {
  const exitCode = ChildProcessSpawner.ExitCode(answer.exitCode);
  const statuses = Data.taggedEnum<ChildProcessSpawner.ExitStatus>();

  const ended = Predicate.isUndefined(answer.signal)
    ? statuses.Exited({
        code: exitCode,
      })
    : statuses.Signaled({
        signal: answer.signal,
      });

  return ChildProcessSpawner.makeHandle({
    all: streamOf(String.concat(answer.stdout, answer.stderr)),
    exitCode: answer.hangs === true ? Effect.never : exitCodeOf(answer),
    exitStatus: answer.hangs === true ? Effect.never : Effect.succeed(ended),
    getInputFd: Function.constant(Sink.drain),
    getOutputFd: Function.constant(Stream.empty),
    isRunning: Effect.succeed(false),
    kill: Function.constant(Effect.void),
    pid: ChildProcessSpawner.ProcessId(1),
    stderr: streamOf(answer.stderr),
    stdin: Sink.drain,
    stdout: streamOf(answer.stdout),
    unref: Effect.succeed(Effect.void),
  });
};

/**
 * A spawner that starts no process: it records each command it is given in `started` and ends it as `answer` says for
 * its command line.
 */
export const scriptedSpawner = (started: Ref.Ref<readonly StartedProcess[]>, answer: (line: string) => ProcessAnswer) => {
  return ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command) {
      const at = yield* Clock.currentTimeMillis;
      const process = startedOf(command, at);

      yield* Ref.update(started, Array.append(process));

      return endedHandle(answer(process.line));
    }),
  );
};
