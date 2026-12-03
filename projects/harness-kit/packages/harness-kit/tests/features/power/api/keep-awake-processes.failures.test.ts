import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, Match, Option, pipe, PlatformError, Predicate, Ref, Sink, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { KeepAwakeProcesses } from '#src/features/power/api/keep-awake-processes.ts';
import { exitStatusOf } from '#tests/helpers/exit-status.ts';

/**
 * A spawner whose every process prints the given text and ends with the given exit.
 */
const spawnerOf = (stdout: string, exitCode: Effect.Effect<ChildProcessSpawner.ExitCode, PlatformError.PlatformError>) => {
  return ChildProcessSpawner.make(() => {
    return Effect.succeed(
      ChildProcessSpawner.makeHandle({
        all: Stream.empty,
        exitCode,
        exitStatus: exitStatusOf(exitCode),
        getInputFd: () => {
          return Sink.drain;
        },
        getOutputFd: () => {
          return Stream.empty;
        },
        isRunning: Effect.succeed(false),
        kill: () => {
          return Effect.void;
        },
        pid: ChildProcessSpawner.ProcessId(1),
        stderr: Stream.empty,
        stdin: Sink.drain,
        stdout: Stream.encodeText(Stream.make(stdout)),
        unref: Effect.succeed(Effect.void),
      }),
    );
  });
};

/**
 * A failure of a child process's given step, of the given kind, with the given cause.
 */
const processFailure = (tag: PlatformError.SystemErrorTag, method: string, cause: Error) => {
  return PlatformError.systemError({
    _tag: tag,
    cause,
    method,
    module: 'ChildProcess',
  });
};

/**
 * A spawner that cannot start any process.
 */
const BROKEN_SPAWNER = ChildProcessSpawner.make(() => {
  return Effect.fail(processFailure('NotFound', 'spawn', new Error('spawn sh ENOENT')));
});

/**
 * The failure of starting a stand-in command on the given spawner.
 */
const startFailure = Effect.fnUntraced(function* (spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) {
  const keepAwakeProcesses = yield* Effect.provideService(KeepAwakeProcesses.make, ChildProcessSpawner.ChildProcessSpawner, spawner);

  return yield* Effect.flip(keepAwakeProcesses.start(['sleep', '30']));
});

/**
 * The script a stand-in `sh -c <script>` call runs, or nothing for any other command.
 */
const scriptOf = (command: ChildProcess.Command) => {
  if (!ChildProcess.isStandardCommand(command)) {
    return '';
  }

  return pipe(Array.get(command.args, 1), Option.filter(Predicate.isString), Option.getOrElse(Function.constant('')));
};

/**
 * A spawner on which the start prints the PID 4242, reading the started process fails, and every stop is recorded.
 */
const unreadableStartSpawner = (stops: Ref.Ref<readonly string[]>) => {
  return ChildProcessSpawner.make((command) => {
    const script = scriptOf(command);

    return Match.value(script).pipe(
      Match.when(String.includes('nohup'), () => {
        return spawnerOf('4242\n', Effect.succeed(ChildProcessSpawner.ExitCode(0))).spawn(command);
      }),
      Match.when(String.includes('lstart'), () => {
        return spawnerOf('', Effect.fail(processFailure('Unknown', 'exitCode', new Error('ps crashed')))).spawn(command);
      }),
      Match.orElse(() => {
        const recorded = Ref.update(stops, (scripts) => {
          return Array.append(scripts, script);
        });

        return Effect.andThen(recorded, spawnerOf('', Effect.succeed(ChildProcessSpawner.ExitCode(0))).spawn(command));
      }),
    );
  });
};

describe('KeepAwakeProcesses failures', () => {
  it.effect('a shell that cannot be started fails with KeepAwakeFailed, naming the step', () => {
    return Effect.gen(function* () {
      const failure = yield* startFailure(BROKEN_SPAWNER);

      assert.strictEqual(failure._tag, 'KeepAwakeFailed');
      assert.include(failure.message, 'The keep-awake start could not run');
    });
  });

  it.effect('a shell a signal ends fails with KeepAwakeFailed, naming the signal', () => {
    return Effect.gen(function* () {
      const signalled = processFailure('Unknown', 'exitCode', new Error("Process interrupted due to receipt of signal: 'SIGKILL'"));

      const failure = yield* startFailure(spawnerOf('', Effect.fail(signalled)));

      assert.strictEqual(failure._tag, 'KeepAwakeFailed');
      assert.include(failure.message, 'SIGKILL');
    });
  });

  it.effect('a start that prints no PID fails with KeepAwakeFailed', () => {
    return Effect.gen(function* () {
      const failure = yield* startFailure(spawnerOf('nohup: failed\n', Effect.succeed(ChildProcessSpawner.ExitCode(0))));

      assert.strictEqual(failure.message, 'The keep-awake start printed no PID (exit 0): ');
      assert.isDefined(failure.cause);
    });
  });

  it.effect('a PID no process has shows nothing', () => {
    return Effect.gen(function* () {
      const keepAwakeProcesses = yield* KeepAwakeProcesses.make;

      const info = yield* keepAwakeProcesses.inspect(4242);

      assert.deepStrictEqual(info, Option.none());
    }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerOf('', Effect.succeed(ChildProcessSpawner.ExitCode(1)))));
  });

  it.effect('a started process whose start time cannot be read is stopped again', () => {
    return Effect.gen(function* () {
      const stops = yield* Ref.make<readonly string[]>([]);

      const spawner = unreadableStartSpawner(stops);
      const failure = yield* startFailure(spawner);
      const stopped = yield* Ref.get(stops);

      assert.strictEqual(failure._tag, 'KeepAwakeFailed');
      assert.lengthOf(stopped, 1);
      assert.include(Array.join(stopped, ''), 'kill -TERM');
    });
  });
});
