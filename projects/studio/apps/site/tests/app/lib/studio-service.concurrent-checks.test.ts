import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { answerNext, recordedCalls } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, MutableHashMap, Option } from 'effect';
import { TestClock } from 'effect/testing';

import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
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
      assert.lengthOf(recordedCalls(applicationFixture.generator.download), 1);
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

  it.effect('removes the result it downloaded when another check recorded a failure meanwhile, and answers with the failure', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const before = yield* storedFiles;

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

      const after = yield* storedFiles;
      assert.strictEqual(checked.status, 'Failed');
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
});
