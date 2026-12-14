import { assert, layer } from '@effect/vitest';
import { recordedCalls } from '@microeinhundert/test-kit';
import { Effect, Schema } from 'effect';

import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { isStored, removeStored } from '#tests/helpers/bucket.ts';
import { concurrently } from '#tests/helpers/concurrent-requests.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { expectSubmissions, keepPending } from '#tests/helpers/provider-probes.ts';
import { resultKey } from '#tests/helpers/storage-keys.ts';

/**
 * Removes a finished generation's stored original, as a lost or purged write would.
 */
const loseStoredResult = Effect.fn('loseStoredResult')(function* (ref: GenerationRef) {
  const applicationFixture = yield* ApplicationFixture;
  const wire = yield* Schema.encodeEffect(GenerationRefSchema)(ref);
  yield* removeStored(applicationFixture.ports.bucket, resultKey(wire));

  return resultKey(wire);
});

layer(applicationLayer, {
  buildPerTest: true,
})('Generation submission and polling', (it) => {
  it.effect('claims concurrent requests with the same ID only once', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;

      yield* concurrently([app.generate(ref), app.generate(ref)]);

      yield* expectSubmissions(1);
    });
  });

  it.effect('returns the provider’s pending status when polling', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;
      yield* app.generate(ref);
      yield* keepPending;

      const polled = yield* checkGeneration(app, ref);

      assert.strictEqual(polled.status, 'Pending');
    });
  });

  it.effect('does not submit a new job while polling', () => {
    return Effect.gen(function* () {
      yield* completed;

      yield* expectSubmissions(1);
    });
  });

  it.effect('reuses an already stored result without downloading it again', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;

      yield* checkGeneration(app, ref);

      assert.lengthOf(recordedCalls(applicationFixture.generator.download), 1);
    });
  });

  it.effect('recovers a ready generation whose stored result is missing', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const key = yield* loseStoredResult(ref);

      yield* checkGeneration(app, ref);

      assert.isTrue(isStored(applicationFixture.ports.bucket, key));
    });
  });

  it.effect('does not resubmit while repairing a missing result', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      yield* loseStoredResult(ref);

      yield* checkGeneration(app, ref);

      yield* expectSubmissions(1);
    });
  });
});
