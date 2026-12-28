import { assert, it } from '@effect/vitest';
import { Array, Effect, Fiber, Ref } from 'effect';

import { startSignal } from '#src/shared/lib/start-signal.ts';

it.effect('waits until the step says that it has started', () => {
  return Effect.gen(function* () {
    const { give, started } = yield* startSignal('the step');
    const order = yield* Ref.make<readonly string[]>([]);
    const waiting = yield* started.pipe(Effect.andThen(Ref.update(order, Array.append('waited'))), Effect.forkChild);

    yield* Effect.yieldNow;
    yield* Ref.update(order, Array.append('started'));
    yield* give;
    yield* Fiber.join(waiting);

    const seen = yield* Ref.get(order);

    assert.deepStrictEqual(seen, ['started', 'waited']);
  });
});
