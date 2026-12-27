import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Function, Layer, Option, pipe, String } from 'effect';

import { KeepAwakeProcesses } from '#src/features/power/api/keep-awake-processes.ts';
import type { KeepAwakeCommand } from '#src/features/power/model/keep-awake-options.ts';

/**
 * A harmless stand-in for a keep-awake command: it holds nothing awake and ends by itself.
 */
const STAND_IN: KeepAwakeCommand = ['sleep', '30'];

/**
 * Starts the stand-in command and stops it when the test ends.
 */
const startStandIn = Effect.gen(function* () {
  const keepAwakeProcesses = yield* KeepAwakeProcesses;
  const started = yield* keepAwakeProcesses.start(STAND_IN);

  yield* Effect.addFinalizer(() => {
    return Option.match(started, {
      onNone: Function.constant(Effect.void),
      onSome: (process) => {
        return Effect.ignore(keepAwakeProcesses.stop(process.pid));
      },
    });
  });

  return Option.getOrThrow(started);
});

layer(KeepAwakeProcesses.layerNoDeps.pipe(Layer.provideMerge(NodeServices.layer)))('KeepAwakeProcesses', (it) => {
  it.effect('starts the command in the background, where it outlives the call that started it, and shows its start time and command line', () => {
    return Effect.gen(function* () {
      const keepAwakeProcesses = yield* KeepAwakeProcesses;
      const started = yield* startStandIn;

      const info = yield* keepAwakeProcesses.inspect(started.pid);

      assert.isTrue(
        Option.exists(info, (process) => {
          return process.started === started.started && pipe(process.commandLine, String.endsWith('sleep 30'));
        }),
      );
    });
  });

  it.effect('starts nothing when the command’s program is not installed', () => {
    return Effect.gen(function* () {
      const keepAwakeProcesses = yield* KeepAwakeProcesses;

      const started = yield* keepAwakeProcesses.start(['harness-kit-no-such-keep-awake-program', '-t', '3600']);

      assert.deepStrictEqual(started, Option.none());
    });
  });

  it.effect('stops the process, after which the PID shows no process', () => {
    return Effect.gen(function* () {
      const keepAwakeProcesses = yield* KeepAwakeProcesses;
      const started = yield* startStandIn;

      yield* keepAwakeProcesses.stop(started.pid);
      const info = yield* keepAwakeProcesses.inspect(started.pid);

      assert.isFalse(
        Option.exists(info, (process) => {
          return process.commandLine === 'sleep 30';
        }),
      );
    });
  });

  it.effect('stopping a process that already ended succeeds', () => {
    return Effect.gen(function* () {
      const keepAwakeProcesses = yield* KeepAwakeProcesses;
      const started = yield* startStandIn;

      yield* keepAwakeProcesses.stop(started.pid);
      yield* keepAwakeProcesses.stop(started.pid);
    });
  });
});
