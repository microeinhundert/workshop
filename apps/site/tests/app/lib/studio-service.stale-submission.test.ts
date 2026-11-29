import { assert, layer } from '@effect/vitest';
import { answerNext } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

import { OperationError } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';

/**
 * A generation left `Submitting`: BFL was asked, but saving its answer failed.
 */
const leftSubmitting = Effect.gen(function* () {
  const setup = yield* prepared;
  const { ports } = yield* ApplicationFixture;
  answerNext(ports.generations.saves, () => {
    return Effect.fail(
      OperationError.make({
        message: 'Storage unavailable',
      }),
    );
  });
  yield* Effect.flip(setup.app.generate(setup.ref));

  return setup;
});

layer(applicationLayer, {
  buildPerTest: true,
})('A submission whose outcome was never saved', (it) => {
  it.effect('reads as still in progress while it is recent', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* leftSubmitting;

      const state = yield* app.poll(ref);

      assert.strictEqual(state.status, 'Submitting');
    });
  });

  it.effect('is recorded as uncertain by a poll once it is a minute old', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* leftSubmitting;
      yield* TestClock.adjust(Duration.minutes(1));

      const state = yield* app.poll(ref);

      assert.strictEqual(state.status, 'Unknown');
    });
  });
});
