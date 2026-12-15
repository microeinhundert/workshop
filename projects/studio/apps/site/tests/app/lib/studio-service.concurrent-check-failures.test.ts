import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { answerAlways, answerNext, structuredLogs } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Layer, MutableHashMap, MutableRef, Option, Predicate } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { BflError, BflResultExpired } from '#src/shared/model/bfl-failures.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { submitted } from '#tests/helpers/application-scenarios.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { isReadyRecord } from '#tests/helpers/ready-record.ts';
import { beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

/**
 * Longer than the erasure refuses for after a generation was created (`ERASURE_GRACE`).
 */
const AFTER_ERASURE_GRACE = Duration.minutes(6);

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
 * The user's stored files, by key.
 */
const storedFiles = Effect.gen(function* () {
  const { ports } = yield* ApplicationFixture;

  return ports.bucket.objects.pipe(MutableHashMap.keys, Array.fromIterable);
});

layer(Layer.merge(applicationLayer, structuredLogs), {
  buildPerTest: true,
})('A check whose record could not be saved or whose user erased their data', (it) => {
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
        isReadyRecord,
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
        if (!isReadyRecord(record) || !MutableRef.getAndSet(isFirst, false)) {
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
      const lines = yield* TestConsole.logLines;
      assert.strictEqual(after.length, before.length + 1);
      assert.deepStrictEqual(
        Array.findFirst(lines, (line) => {
          return Predicate.hasProperty(line, 'message') && line.message === 'derived_file_kept_unconfirmed';
        }),
        Option.some({
          annotations: {
            failure: 'OperationError',
            requestId: ref.requestId,
          },
          message: 'derived_file_kept_unconfirmed',
        }),
      );
    });
  });

  it.effect('answers not found when the original of a generation erased meanwhile could not be removed', () => {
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
        isReadyRecord,
        erasing.pipe(
          Effect.andThen(
            Effect.sync(() => {
              answerAlways(applicationFixture.ports.bucket.deletes, () => {
                return Promise.reject(new Error('The bucket could not delete the original'));
              });
            }),
          ),
        ),
      );

      const check = yield* checkGeneration(app, ref).pipe(Effect.flip);

      const lines = yield* TestConsole.logLines;
      assert.strictEqual(check._tag, 'NotFoundError');
      assert.deepStrictEqual(
        Array.findFirst(lines, (line) => {
          return Predicate.hasProperty(line, 'message') && line.message === 'derived_file_unpurged';
        }),
        Option.some({
          annotations: {
            failure: 'OperationError',
          },
          message: 'derived_file_unpurged',
        }),
      );
    });
  });
});
