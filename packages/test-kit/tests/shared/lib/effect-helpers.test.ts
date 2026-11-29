import { assert, describe, it } from '@effect/vitest';
import { Console, Duration, Effect, Exit, Fiber, Metric, MutableRef, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { freshMetricRegistry, withFreshMetrics } from '#src/features/logs/lib/metric-registry.ts';
import { counted, countOf } from '#src/features/logs/lib/metrics.ts';
import { recordedConsole } from '#src/features/logs/lib/recorded-console.ts';
import { quiet, settled } from '#src/features/views/lib/component-views.ts';
import { firstOf } from '#src/shared/lib/first-of.ts';
import { unusedCrypto } from '#src/shared/lib/unused-crypto.ts';
import { decodeJson, encodeJson } from '#src/shared/lib/wire.ts';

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

describe('Effect helpers', () => {
  describe('First of', () => {
    it.effect('succeeds with the first item and fails without one', () => {
      return Effect.gen(function* () {
        const first = yield* firstOf(['a', 'b']);
        const none = yield* Effect.exit(firstOf([]));

        assert.strictEqual(first, 'a');
        assert.isTrue(Exit.isFailure(none));
      });
    });
  });

  describe('Wire JSON', () => {
    it.effect('encodes a value to JSON text and decodes it back', () => {
      return Effect.gen(function* () {
        const text = yield* encodeJson({
          list: [1, true, null],
        });

        const decoded = yield* decodeJson(text);

        assert.strictEqual(text, '{"list":[1,true,null]}');
        assert.deepStrictEqual(decoded, {
          list: [1, true, null],
        });
      });
    });
  });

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

  describe('Recorded consoles', () => {
    it.effect('records the error, info and warning lines by their level', () => {
      return Effect.gen(function* () {
        const recorded = yield* recordedConsole;

        yield* Effect.gen(function* () {
          yield* Console.error('broken', 'twice');
          yield* Console.info('started');
          yield* Console.warn('slow');
        }).pipe(Effect.provideService(Console.Console, recorded.console));

        const errors = yield* recorded.loggedLines('error');
        const every = yield* recorded.everyLoggedLine;

        assert.deepStrictEqual(errors, ['broken twice']);
        assert.deepStrictEqual(every, ['broken twice', 'started', 'slow']);
      });
    });
  });

  describe('Unused crypto', () => {
    it.effect('builds working Web Crypto services', () => {
      return Effect.gen(function* () {
        const { aead, random } = yield* unusedCrypto;

        const bytes = yield* random.randomBytes(4);

        assert.lengthOf(bytes, 4);
        assert.isDefined(aead);
      });
    });
  });

  describe('Component views', () => {
    it.effect('waits until a view shows what a test expects', () => {
      return Effect.gen(function* () {
        const polls = MutableRef.make(0);

        const waiting = yield* Effect.forkChild(
          settled(() => {
            return MutableRef.incrementAndGet(polls) === 3;
          }),
        );

        yield* TestClock.adjust(Duration.millis(20));
        yield* Fiber.join(waiting);

        assert.strictEqual(MutableRef.get(polls), 3);
      });
    });

    it.effect('stops looking for something that does not happen after a short while', () => {
      return Effect.gen(function* () {
        const polls = MutableRef.make(0);

        const waiting = yield* Effect.forkChild(
          quiet(() => {
            MutableRef.increment(polls);

            return false;
          }),
        );

        yield* TestClock.adjust(Duration.seconds(1));
        yield* Fiber.join(waiting);

        assert.strictEqual(MutableRef.get(polls), 21);
      });
    });
  });
});
