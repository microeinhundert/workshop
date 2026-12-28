import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Layer, Path, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { runGate } from '#src/features/gate/lib/gate-run.ts';
import { GateNameSchema } from '#src/features/gate/model/gate.ts';
import { awaitStarted, exitCodeOf, GATE_SERVICES, groupOfRun, inGateStore, isGroupAlive, isPrintedBefore, locksIn, onlyRunFile, otherCopy, printedLines, shellGate, storeAndCopy } from '#tests/helpers/gate-runs.ts';

layer(Layer.merge(GATE_SERVICES, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('Gate run, exclusive', (it) => {
  it.effect('a second exclusive run queues behind the first and starts once it ended; the lock is released after', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      const first = yield* runGate(
        shellGate(copy, 'sleep 1 && : > first-ended', {
          exclusive: true,
          name: GateNameSchema.make('first'),
        }),
      ).pipe(inGateStore(store), Effect.forkChild);

      yield* awaitStarted(store, 'first');

      const second = yield* exitCodeOf(
        runGate(
          shellGate(copy, 'test -f first-ended', {
            exclusive: true,
            name: GateNameSchema.make('second'),
          }),
        ).pipe(inGateStore(store)),
      );

      yield* Fiber.join(first);

      const lines = yield* printedLines;
      const locks = yield* locksIn(store);

      assert.strictEqual(second, 0, 'the second command ran before the first command ended');
      assert.isTrue(isPrintedBefore(lines, 'second · log', 'second queued behind first.'));
      assert.isTrue(isPrintedBefore(lines, 'second queued behind first.', 'second started'));
      assert.deepStrictEqual(locks, []);
    });
  });

  it.effect('a queued run that never gets the lock exits 124 and records timeout (queued)', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      const first = yield* runGate(
        shellGate(copy, 'sleep 3', {
          exclusive: true,
          name: GateNameSchema.make('first'),
        }),
      ).pipe(inGateStore(store), Effect.forkChild);

      yield* awaitStarted(store, 'first');

      const code = yield* exitCodeOf(
        runGate(
          shellGate(copy, 'true', {
            exclusive: true,
            name: GateNameSchema.make('second'),
            timeout: Duration.seconds(1),
          }),
        ).pipe(inGateStore(store)),
      );

      const record = yield* onlyRunFile(store, 'second', '.exit');

      yield* Fiber.interrupt(first);

      assert.strictEqual(code, 124);
      assert.strictEqual(record, 'timeout (queued)\n');
    });
  });

  it.effect('an exclusive run in another working copy does not wait', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;
      const other = yield* otherCopy;

      const first = yield* runGate(
        shellGate(copy, 'sleep 3', {
          exclusive: true,
          name: GateNameSchema.make('first'),
        }),
      ).pipe(inGateStore(store), Effect.forkChild);

      yield* awaitStarted(store, 'first');

      yield* runGate(
        shellGate(other, 'true', {
          exclusive: true,
          name: GateNameSchema.make('second'),
        }),
      ).pipe(inGateStore(store));

      const lines = yield* printedLines;

      yield* Fiber.interrupt(first);

      assert.include(lines, 'harness-kit gate: second exited 0');
      assert.include(lines, 'harness-kit gate: first started');
      assert.isFalse(Array.some(lines, String.includes('queued behind')));
    });
  });

  it.effect("a run in a subfolder queues behind its repository's run", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { copy, store } = yield* storeAndCopy;

      const first = yield* runGate(
        shellGate(copy, 'sleep 1', {
          exclusive: true,
          name: GateNameSchema.make('first'),
        }),
      ).pipe(inGateStore(store), Effect.forkChild);

      yield* awaitStarted(store, 'first');

      yield* runGate(
        shellGate(path.join(copy, 'packages', 'app'), 'true', {
          exclusive: true,
          name: GateNameSchema.make('second'),
        }),
      ).pipe(inGateStore(store));

      yield* Fiber.join(first);

      const lines = yield* printedLines;

      assert.isTrue(isPrintedBefore(lines, 'second queued behind first.', 'second started'));
    });
  });

  it.effect('a child the command left running is stopped with its group when the command ends, so the lock is free', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      yield* runGate(
        shellGate(copy, 'sleep 30 >/dev/null 2>&1 & exit 0', {
          exclusive: true,
        }),
      ).pipe(inGateStore(store));

      const group = yield* groupOfRun(store, 'test');
      const alive = yield* isGroupAlive(group);
      const locks = yield* locksIn(store);

      assert.isFalse(alive);
      assert.deepStrictEqual(locks, []);
    });
  });
});
