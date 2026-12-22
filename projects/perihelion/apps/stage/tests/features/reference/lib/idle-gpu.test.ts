import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { failing, HANGING, inRealTime, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Function, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { awaitIdleGpu } from '#src/features/reference/lib/idle-gpu.ts';
import { GpuBusy, GpuUtilizationUnreadable } from '#src/features/reference/model/reference-failures.ts';
import { gpuSamples } from '#tests/helpers/gpu-samples.ts';

/**
 * Starts the wait for an idle GPU with every process answered as `answer` says: the fiber, and what it started.
 */
const forkWait = Effect.fnUntraced(function* (answer: (line: string) => ProcessAnswer) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const fiber = yield* awaitIdleGpu.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)), Effect.forkChild);

  return {
    fiber,
    started,
  };
});

/**
 * How many processes a wait has started so far.
 */
const startedCount = Effect.fnUntraced(function* (started: Ref.Ref<readonly StartedProcess[]>) {
  const processes = yield* Ref.get(started);

  return Array.length(processes);
});

layer(NodeServices.layer)('The wait for an idle GPU', (it) => {
  it.effect('reads the device utilization of the accelerators with ioreg, every 500 ms, until four samples in a row are at most 5 %', () => {
    return Effect.gen(function* () {
      // 8 is busy for the device, though its tiler (2) and renderer (4) are idle.
      const { fiber, started } = yield* forkWait(gpuSamples([80, 3, 5, 8, 1, 0, 2, 2]));

      yield* TestClock.adjust(Duration.seconds(2.5));

      const sampledSoFar = yield* startedCount(started);

      assert.strictEqual(sampledSoFar, 6);

      yield* TestClock.adjust(Duration.seconds(1));
      yield* Fiber.join(fiber);

      const processes = yield* Ref.get(started);

      assert.deepStrictEqual(
        Array.dedupe(
          Array.map(processes, ({ line }) => {
            return line;
          }),
        ),
        ['ioreg -r -d 1 -c IOAccelerator'],
      );
      assert.strictEqual(Array.length(processes), 8);
    });
  });

  it.effect('fails with GpuBusy once the GPU stayed busy for 5 minutes', () => {
    return Effect.gen(function* () {
      const { fiber } = yield* forkWait(gpuSamples([60]));

      yield* TestClock.adjust(Duration.minutes(5));

      const failure = yield* Effect.flip(Fiber.join(fiber));

      deepStrictEqual(
        failure,
        GpuBusy.make({
          message: 'Another program kept the GPU busy (above 5 % for 5 minutes): close it and run the benchmark again.',
        }),
      );
    });
  });

  it.effect('fails with GpuUtilizationUnreadable where ioreg prints no device utilization', () => {
    return Effect.gen(function* () {
      const { fiber } = yield* forkWait(Function.constant(printing('+-o IOAccelerator\n')));
      const failure = yield* Effect.flip(Fiber.join(fiber));

      deepStrictEqual(
        failure,
        GpuUtilizationUnreadable.make({
          message: 'ioreg printed no "Device Utilization %" of an Apple GPU, so the benchmark cannot tell whether the GPU is idle.',
        }),
      );
    });
  });

  it.effect('fails with GpuUtilizationUnreadable where ioreg fails', () => {
    return Effect.gen(function* () {
      const { fiber } = yield* forkWait(Function.constant(failing('ioreg: no such class')));
      const failure = yield* Effect.flip(Fiber.join(fiber));

      deepStrictEqual(
        failure,
        GpuUtilizationUnreadable.make({
          message: 'ioreg ended with exit code 1 (ioreg: no such class), so the benchmark cannot tell whether the GPU is idle.',
        }),
      );
    });
  });

  it.effect('fails with GpuUtilizationUnreadable where ioreg has not answered after ten seconds, long before the wait gives up', () => {
    return Effect.gen(function* () {
      const { fiber } = yield* forkWait(Function.constant(HANGING));

      yield* TestClock.adjust(Duration.seconds(10));

      const failure = yield* Effect.flip(Fiber.join(fiber)).pipe(inRealTime('The wait for an idle GPU'));

      deepStrictEqual(
        failure,
        GpuUtilizationUnreadable.make({
          message: 'ioreg had not finished after 10s, so the benchmark cannot tell whether the GPU is idle.',
        }),
      );
    });
  });

  it.effect('fails with GpuUtilizationUnreadable where ioreg cannot be started', () => {
    return Effect.gen(function* () {
      const failure = yield* awaitIdleGpu.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.flip);

      deepStrictEqual(
        failure,
        GpuUtilizationUnreadable.make({
          message: 'ioreg could not be run: NotFound: ChildProcess.spawn, so the benchmark cannot tell whether the GPU is idle.',
        }),
      );
    });
  });
});
