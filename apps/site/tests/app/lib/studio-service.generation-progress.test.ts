import { assert, layer } from '@effect/vitest';
import { Array, Effect, Fiber, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { submitted } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions, keepPending, statusChecks } from '#tests/helpers/provider-probes.ts';

layer(applicationLayer, {
  buildPerTest: true,
})('Generation progress', (it) => {
  it.effect('ends with the stored result once the generation is ready', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;

      const outcomes = yield* Stream.runCollect(app.generationProgress(ref));

      const statuses = Array.map(outcomes, (outcome) => {
        return [outcome.status, outcome.polling.continuePolling];
      });

      assert.deepStrictEqual(statuses, [['Ready', false]]);
    });
  });

  it.effect('checks a pending generation once per check interval', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;
      yield* keepPending;

      yield* Effect.forkScoped(Stream.runDrain(app.generationProgress(ref)));
      yield* TestClock.adjust('1 second');
      const first = yield* statusChecks;
      yield* TestClock.adjust('2 seconds');
      const second = yield* statusChecks;

      assert.deepStrictEqual([first, second], [1, 2]);
    });
  });

  it.effect('stops checking once its reader is interrupted', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;
      yield* keepPending;
      const following = yield* Effect.forkScoped(Stream.runDrain(app.generationProgress(ref)));
      yield* TestClock.adjust('1 second');

      yield* Fiber.interrupt(following);
      yield* TestClock.adjust('5 seconds');

      const checks = yield* statusChecks;
      assert.strictEqual(checks, 1);
    });
  });

  it.effect('never submits anything while following a generation', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;

      yield* Stream.runDrain(app.generationProgress(ref));

      yield* expectSubmissions(1);
    });
  });
});
