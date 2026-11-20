import { layer } from '@effect/vitest';
import { assertTrue, strictEqual } from '@effect/vitest/utils';
import { Effect, Schema } from 'effect';

import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { isStored, removeStored } from '#tests/helpers/bucket.ts';
import { keepPending } from '#tests/helpers/provider-probes.ts';
import { resultKey } from '#tests/helpers/storage-keys.ts';
import { type GenerationRef, GenerationRefSchema } from '@/shared/model/identifiers';

/**
 * Removes a finished generation's stored original, as a lost or purged write would.
 */
const loseStoredResult = Effect.fn('loseStoredResult')(function* (ref: GenerationRef) {
  const fixture = yield* ApplicationFixture;
  const wire = yield* Schema.encodeEffect(GenerationRefSchema)(ref);
  yield* removeStored(fixture.ports.bucket, resultKey(wire));

  return resultKey(wire);
});

layer(applicationLayer, { buildPerTest: true })('Generation submission and polling', (it) => {
  it.effect('claims concurrent requests with the same ID only once', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* prepared;
      yield* Effect.all([app.generate(ref), app.generate(ref)], { concurrency: 'unbounded' });
      strictEqual(fixture.generator.submit.mock.calls.length, 1);
    });
  });

  it.effect('returns the provider’s pending status when polling', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;
      yield* app.generate(ref);
      yield* keepPending;
      strictEqual((yield* app.poll(ref)).status, 'Pending');
    });
  });

  it.effect('does not submit a new job while polling', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      yield* completed;
      strictEqual(fixture.generator.submit.mock.calls.length, 1);
    });
  });

  it.effect('reuses an already stored result without downloading it again', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      yield* app.poll(ref);
      strictEqual(fixture.generator.download.mock.calls.length, 1);
    });
  });

  it.effect('recovers a ready generation whose stored result is missing', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const key = yield* loseStoredResult(ref);
      yield* app.poll(ref);
      assertTrue(isStored(fixture.ports.bucket, key));
    });
  });

  it.effect('does not resubmit while repairing a missing result', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      yield* loseStoredResult(ref);
      yield* app.poll(ref);
      strictEqual(fixture.generator.submit.mock.calls.length, 1);
    });
  });
});
