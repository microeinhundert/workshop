import { exitStatusOf } from '@microeinhundert/test-kit/shared/lib/process-exits.ts';
import { Array, Effect, Function, Layer, MutableRef, Option, PlatformError, Schema, Sink, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * One call of the scripted `gh`: its arguments, the folder it ran in (none for the process's own) and what it read on
 * standard input.
 */
export interface GhCall {
  readonly args: readonly string[];
  readonly cwd: Option.Option<string>;
  readonly stdin: string;
}

/**
 * How the scripted `gh` answers a call: its exit code and what it writes.
 */
export interface GhReply {
  readonly exitCode: number;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * Writes a JSON value as text.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * A reply that prints the given value as JSON and exits with 0, as `gh api` does.
 */
export const ghJson = (value: Schema.Json) => {
  return Effect.map(encodeJson(value), (stdout): GhReply => {
    return {
      exitCode: 0,
      stderr: '',
      stdout,
    };
  });
};

/**
 * A reply that writes the given message on standard error and exits with the given code, as a failing `gh` does.
 */
export const ghFailure = (exitCode: number, stderr: string) => {
  return Effect.succeed<GhReply>({
    exitCode,
    stderr,
    stdout: '',
  });
};

/**
 * What a command was given on standard input, as text; nothing when its input is not a stream.
 */
const stdinText = (command: ChildProcess.StandardCommand) => {
  const { stdin } = command.options;

  if (Stream.isStream(stdin)) {
    return stdin.pipe(Stream.decodeText, Stream.mkString);
  }

  return Effect.succeed('');
};

/**
 * The handle of a process that has already written the given reply and exited with its code.
 */
export const finishedHandle = (reply: GhReply) => {
  const stdout = Stream.encodeText(Stream.make(reply.stdout));
  const stderr = Stream.encodeText(Stream.make(reply.stderr));

  return ChildProcessSpawner.makeHandle({
    all: Stream.merge(stdout, stderr),
    exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(reply.exitCode)),
    exitStatus: exitStatusOf(Effect.succeed(ChildProcessSpawner.ExitCode(reply.exitCode))),
    getInputFd: Function.constant(Sink.drain),
    getOutputFd: Function.constant(Stream.empty),
    isRunning: Effect.succeed(false),
    kill: Function.constant(Effect.void),
    pid: ChildProcessSpawner.ProcessId(1),
    stderr,
    stdin: Sink.drain,
    stdout,
    unref: Effect.succeed(Effect.void),
  });
};

/**
 * A scripted `gh`, in place of GitHub's CLI: a process spawner that answers every `gh` command with the reply `answer`
 * gives for its call and records the call in `calls`, as a `layer` or the `spawner` itself. Any other command is a
 * defect.
 */
export const scriptedGh = (answer: (call: GhCall) => Effect.Effect<GhReply, Schema.SchemaError>) => {
  const calls = MutableRef.make<readonly GhCall[]>([]);

  const spawner = ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command) {
      if (!ChildProcess.isStandardCommand(command) || command.command !== 'gh') {
        return yield* Effect.die(`The scripted gh runs only gh, not ${command._tag}`);
      }

      const call: GhCall = {
        args: Array.map(command.args, String),
        cwd: Option.fromUndefinedOr(command.options.cwd),
        stdin: yield* stdinText(command),
      };

      MutableRef.update(calls, (recorded) => {
        return [...recorded, call];
      });

      const reply = yield* Effect.orDie(answer(call));

      return finishedHandle(reply);
    }),
  );

  return {
    calls,
    layer: Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, spawner),
    spawner,
  };
};

/**
 * Runs an effect on an adapter's layer built on the given process spawner.
 */
export const runOnSpawner = Effect.fnUntraced(function* <Success, Failure, Service>(
  spawner: Layer.Layer<ChildProcessSpawner.ChildProcessSpawner>,
  adapter: Layer.Layer<Service, never, ChildProcessSpawner.ChildProcessSpawner>,
  use: Effect.Effect<Success, Failure, Service>,
) {
  const context = yield* adapter.pipe(Layer.provide(spawner), Layer.build);

  return yield* Effect.provideContext(use, context);
});

/**
 * Runs an effect on an adapter's layer built on a scripted `gh` that answers with `answer`, and returns its result
 * beside the calls `gh` received.
 */
export const runOnScriptedGh = Effect.fnUntraced(function* <Success, Failure, Service>(
  answer: (call: GhCall) => Effect.Effect<GhReply, Schema.SchemaError>,
  adapter: Layer.Layer<Service, never, ChildProcessSpawner.ChildProcessSpawner>,
  use: Effect.Effect<Success, Failure, Service>,
) {
  const gh = scriptedGh(answer);
  const result = yield* runOnSpawner(gh.layer, adapter, use);

  return {
    calls: MutableRef.get(gh.calls),
    result,
  };
});

/**
 * The arguments of the call of the given index, or none when there was no such call.
 */
export const argsOf = (calls: readonly GhCall[], index: number): readonly string[] => {
  return Option.match(Array.get(calls, index), {
    onNone: Function.constant([]),
    onSome: (call) => {
      return call.args;
    },
  });
};

/**
 * A process spawner on which `gh` cannot be started, as on a machine without GitHub's CLI.
 */
export const missingGh = Layer.succeed(
  ChildProcessSpawner.ChildProcessSpawner,
  ChildProcessSpawner.make(() => {
    return Effect.fail(
      PlatformError.systemError({
        _tag: 'NotFound',
        cause: new Error('spawn gh ENOENT'),
        method: 'spawn',
        module: 'ChildProcess',
      }),
    );
  }),
);

/**
 * A process spawner whose `gh` never writes and never exits, as a `gh` waiting on a stalled network does.
 */
export const hangingGh = Layer.succeed(
  ChildProcessSpawner.ChildProcessSpawner,
  ChildProcessSpawner.make(() => {
    return Effect.succeed(
      ChildProcessSpawner.makeHandle({
        all: Stream.never,
        exitCode: Effect.never,
        exitStatus: exitStatusOf(Effect.never),
        getInputFd: Function.constant(Sink.drain),
        getOutputFd: Function.constant(Stream.never),
        isRunning: Effect.succeed(true),
        kill: Function.constant(Effect.void),
        pid: ChildProcessSpawner.ProcessId(1),
        stderr: Stream.never,
        stdin: Sink.drain,
        stdout: Stream.never,
        unref: Effect.succeed(Effect.void),
      }),
    );
  }),
);
