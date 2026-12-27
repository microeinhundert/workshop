import { assert, describe, it } from '@effect/vitest';
import { Effect, Metric, Option } from 'effect';

import { freshMetricRegistry, withFreshMetrics } from '#src/features/metrics/lib/metric-registry.ts';
import { counted, countOf } from '#src/features/metrics/lib/metrics.ts';

/**
 * A counter of sent images, by their format.
 */
const sent = Metric.counter('sent_images');

/**
 * The sent-images counter of one format.
 */
const sentAs = (format: string) => {
  return Metric.withAttributes(sent, {
    format,
  });
};

/**
 * The count of sent images of one format.
 */
const sentCount = (format: string) => {
  return countOf('sent_images', {
    format,
  });
};

describe('Metrics', () => {
  it.effect('reads the count of a counter with exactly the given attributes', () => {
    return withFreshMetrics(
      Effect.gen(function* () {
        yield* Metric.update(sentAs('png'), 2);
        yield* Metric.update(sentAs('jpeg'), 1);
        yield* Metric.update(sent, 3);

        const counts = yield* Effect.all([sentCount('png'), sentCount('gif'), countOf('sent_images', {})], {
          concurrency: 1,
        });

        const missing = yield* counted('missing', {});

        assert.deepStrictEqual(counts, [2, 0, 3]);
        assert.isTrue(Option.isNone(missing));
      }),
    );
  });

  it.effect('gives every test case a registry of its own', () => {
    return Effect.gen(function* () {
      yield* withFreshMetrics(Metric.update(sentAs('webp'), 1));

      const count = yield* withFreshMetrics(sentCount('webp'));

      assert.strictEqual(count, 0);
      assert.strictEqual(freshMetricRegistry().size, 0);
    });
  });
});
