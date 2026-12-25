import { assert, layer } from '@effect/vitest';
import { Effect, Fiber, Layer } from 'effect';
import { TestConsole } from 'effect/testing';

import { runGate } from '#src/features/gate/lib/gate-run.ts';
import { GateNameSchema } from '#src/features/gate/model/gate.ts';
import { awaitStarted, exitCodeOf, GATE_SERVICES, inGateStore, onlyRunFile, shellGate, storeAndCopy } from '#tests/helpers/gate-runs.ts';
import { withRunawayWall } from '#tests/helpers/stepped-clock.ts';

layer(Layer.merge(GATE_SERVICES, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('Gate run while the time of day jumps ahead', (it) => {
  it.effect('a command keeps the whole of its time limit', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;
      const code = yield* exitCodeOf(runGate(shellGate(copy, 'sleep 0.3')).pipe(inGateStore(store), withRunawayWall));
      const record = yield* onlyRunFile(store, 'test', '.exit');

      assert.strictEqual(code, 0);
      assert.strictEqual(record, 'exited 0\n');
    });
  });

  it.effect('a queued run waits for the lock until its holder is done', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      const first = yield* runGate(
        shellGate(copy, 'sleep 0.5', {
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
          }),
        ).pipe(inGateStore(store), withRunawayWall),
      );

      const record = yield* onlyRunFile(store, 'second', '.exit');

      yield* Fiber.join(first);

      assert.strictEqual(code, 0);
      assert.strictEqual(record, 'exited 0\n');
    });
  });
});
