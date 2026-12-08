import { Array, Data, Effect, Function, Match, Option, Predicate, Ref, Sink, Stream, String } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * A process a scripted spawner started: its command line as one string (`npm stage publish …`) and the folder it ran in.
 */
export interface StartedProcess {
  readonly cwd: Option.Option<string>;
  readonly line: string;
}

/**
 * How a scripted process ends: its exit code and what it wrote.
 */
export interface ProcessAnswer {
  readonly exitCode: number;
  readonly stderr: string;
  readonly stdout: string;
}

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
 * What a command started: its command line, none for a pipeline, and the folder it ran in.
 */
const startedOf = (command: ChildProcess.Command): StartedProcess => {
  return Match.value(command).pipe(
    Match.tag('StandardCommand', (standard): StartedProcess => {
      const cwd: unknown = standard.options.cwd;

      return {
        cwd: Option.liftPredicate(cwd, Predicate.isString),
        line: Array.join(Array.map([standard.command, ...standard.args], globalThis.String), ' '),
      };
    }),
    Match.orElse(
      Function.constant<StartedProcess>({
        cwd: Option.none(),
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
 * The handle of a process that has ended as the answer says.
 */
const endedHandle = (answer: ProcessAnswer) => {
  const exitCode = ChildProcessSpawner.ExitCode(answer.exitCode);

  return ChildProcessSpawner.makeHandle({
    all: streamOf(String.concat(answer.stdout, answer.stderr)),
    exitCode: Effect.succeed(exitCode),
    exitStatus: Effect.succeed(
      Data.taggedEnum<ChildProcessSpawner.ExitStatus>().Exited({
        code: exitCode,
      }),
    ),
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
  return ChildProcessSpawner.make((command) => {
    const process = startedOf(command);

    return Effect.as(Ref.update(started, Array.append(process)), endedHandle(answer(process.line)));
  });
};
