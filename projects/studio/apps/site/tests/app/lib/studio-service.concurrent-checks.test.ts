import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { answerAlways, answerNext, recordedCalls } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, MutableHashMap, MutableRef, Option, PubSub } from 'effect';
import { TestClock } from 'effect/testing';

import { GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
import { BflError, BflResultExpired } from '#src/shared/model/bfl-failures.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { submitted } from '#tests/helpers/application-scenarios.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

/**
 * Longer than the erasure refuses for after a generation was created (`ERASURE_GRACE`).
 */
const AFTER_ERASURE_GRACE = Duration.minutes(6);

/**
 * The answer of a provider that is still generating the image.
 */
const stillGenerating = () => {
  return Effect.succeed(
    ProviderObservationSchema.make({
      status: 'Generating',
    }),
  );
};

/**
 * The answer of a provider that failed the job.
 */
const providerFailure = () => {
  return Effect.succeed(
    ProviderObservationSchema.make({
      status: 'Failed',
    }),
  );
};

/**
 * A save the storage could not complete.
 */
const storageFailure = () => {
  return Effect.fail(
    OperationError.make({
      message: 'Studio could not complete this operation',
    }),
  );
};

/**
 * Download of a result whose delivery URL expired.
 */
const expiredDownload = () => {
  return Effect.fail(
    BflError.make({
      message: 'The delivery URL expired',
      reason: BflResultExpired.make(),
    }),
  );
};

/**
 * How many results were announced as completed since the subscription was taken.
 */
const completions = Effect.fn('completions')(function* (subscription: PubSub.Subscription<typeof GenerationEventSchema.Type>) {
  const events = yield* PubSub.takeAll(subscription);

  return Array.length(Array.filter(events, GenerationEventSchema.isAnyOf(['GenerationCompleted'])));
});

/**
 * Matches the save of a generation whose result was downloaded.
 */
const isResult = (record: GenerationRecord) => {
  return record.status === 'Ready';
};

/**
 * The user's stored files, by key.
 */
const storedFiles = Effect.gen(function* () {
  const { ports } = yield* ApplicationFixture;

  return ports.bucket.objects.pipe(MutableHashMap.keys, Array.fromIterable);
});

/**
 * Matches the save of progress the provider reported.
 */
const isProgress = (record: GenerationRecord) => {
  return record.status === 'Generating';
};

layer(applicationLayer, {
  buildPerTest: true,
})('A check that saves after another check of the same generation', (it) => {
  it.effect('keeps a result another check stored while progress was being saved, and answers with it', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;
      answerNext(applicationFixture.generator.poll, stillGenerating);

      const concurrentCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isProgress,
        concurrentCheck,
      );

      const checked = yield* checkGeneration(app, ref);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      assert.strictEqual(checked.status, 'Ready');
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Ready',
      );
      const announced = yield* completions(subscription);
      assert.lengthOf(recordedCalls(applicationFixture.generator.download), 1);
      assert.strictEqual(announced, 1);
    });
  });

  it.effect('announces the result once when two checks download it side by side', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;

      const concurrentCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isResult,
        concurrentCheck,
      );

      const checked = yield* checkGeneration(app, ref);
      const announced = yield* completions(subscription);

      assert.strictEqual(checked.status, 'Ready');
      assert.strictEqual(announced, 1);
    });
  });

  it.effect('keeps a failure another check recorded while progress was being saved, and answers with it', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerNext(applicationFixture.generator.poll, stillGenerating);
      answerNext(applicationFixture.generator.poll, providerFailure);

      const concurrentCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isProgress,
        concurrentCheck,
      );

      const checked = yield* checkGeneration(app, ref);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      assert.strictEqual(checked.status, 'Failed');
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Failed',
      );
    });
  });

  it.effect('keeps the result it downloaded when another check recorded a failure meanwhile, and answers with the result', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;

      const concurrentCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isResult,
        Effect.suspend(() => {
          answerNext(applicationFixture.generator.poll, providerFailure);

          return concurrentCheck;
        }),
      );

      const checked = yield* checkGeneration(app, ref);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      const original = yield* applicationFixture.ports.results.head(ref);
      assert.strictEqual(checked.status, 'Ready');
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Ready',
      );
      assert.isTrue(Option.isSome(original));
    });
  });

  it.effect('leaves no original behind when its record could not be saved and the result expired before the next check', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const before = yield* storedFiles;
      answerNext(applicationFixture.ports.generations.saves, storageFailure);

      yield* Effect.flip(checkGeneration(app, ref));
      answerNext(applicationFixture.generator.download, expiredDownload);
      const checked = yield* checkGeneration(app, ref);

      const after = yield* storedFiles;
      assert.strictEqual(checked.status, 'Rejected');
      assert.deepStrictEqual(after, before);
    });
  });

  it.effect('leaves no generation and no result behind when it stores its result after an erasure of the user’s data', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      yield* TestClock.adjust(AFTER_ERASURE_GRACE);

      const erasing = yield* detached((studio) => {
        return studio.eraseAll();
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isResult,
        erasing,
      );

      const check = yield* checkGeneration(app, ref).pipe(Effect.flip);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      const files = yield* storedFiles;
      assert.strictEqual(check._tag, 'NotFoundError');
      assertNone(stored);
      assert.deepStrictEqual(files, []);
    });
  });

  it.effect('keeps the original another check made ready when its own save of the record fails', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;

      const concurrentCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      const isFirst = MutableRef.make(true);

      answerAlways(applicationFixture.ports.generations.saves, (record) => {
        if (!isResult(record) || !MutableRef.getAndSet(isFirst, false)) {
          return applicationFixture.ports.generations.repository.save(record);
        }

        return concurrentCheck.pipe(Effect.orDie, Effect.andThen(storageFailure()));
      });

      const failure = yield* Effect.flip(checkGeneration(app, ref));

      const stored = yield* applicationFixture.ports.generations.get(ref);
      const original = yield* applicationFixture.ports.results.head(ref);
      assert.strictEqual(failure._tag, 'OperationError');
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Ready',
      );
      assert.isTrue(Option.isSome(original));
    });
  });

  it.effect('keeps the original when its record could not be saved and the record that stands cannot be read', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const before = yield* storedFiles;

      answerNext(applicationFixture.ports.generations.saves, () => {
        answerNext(applicationFixture.ports.generations.reads, storageFailure);

        return storageFailure();
      });

      yield* Effect.flip(checkGeneration(app, ref));

      const after = yield* storedFiles;
      assert.strictEqual(after.length, before.length + 1);
    });
  });
});
