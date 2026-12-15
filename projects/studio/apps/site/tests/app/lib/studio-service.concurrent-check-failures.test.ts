import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { answerAlways, answerNext, structuredLogs } from '@microeinhundert/test-kit';
import { Deferred, Duration, Effect, Fiber, Function, Layer, MutableRef, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { RESULT_EXPIRY_AGE } from '#src/features/generations/model/result-delivery.ts';
import { BflError, BflResultExpired } from '#src/shared/model/bfl-failures.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { submitted } from '#tests/helpers/application-scenarios.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { isReadyRecord } from '#tests/helpers/ready-record.ts';
import { storageFailure } from '#tests/helpers/storage-failure.ts';
import { storedFiles } from '#tests/helpers/stored-files.ts';
import { beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

/**
 * Longer than the erasure refuses for after a generation was created (`ERASURE_GRACE`).
 */
const AFTER_ERASURE_GRACE = Duration.minutes(6);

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

layer(Layer.merge(applicationLayer, structuredLogs), {
  buildPerTest: true,
})('A check whose record could not be saved or whose user erased their data', (it) => {
  it.effect('makes the generation ready with its original when the next check follows a failed save', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerNext(applicationFixture.ports.generations.saves, Function.constant(storageFailure));

      yield* Effect.flip(checkGeneration(app, ref));
      const checked = yield* checkGeneration(app, ref);

      const original = yield* applicationFixture.ports.results.head(ref);
      assert.strictEqual(checked.status, 'Ready');
      assert.isTrue(Option.isSome(original));
    });
  });

  it.effect('keeps the original a check wrote while the other check, whose save failed, read the record as pending', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const savesCount = MutableRef.make(0);
      const otherAtSave = yield* Deferred.make<void>();
      const otherMaySave = yield* Deferred.make<void>();

      const otherCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref).pipe(Effect.asVoid, Effect.orDie);
      });

      // The first check saves while the other one has stored its original and waits to save its own: the first
      // check's save fails, its re-read finds the record pending, and only then does the other save the result.
      const otherFiber = yield* Deferred.make<Fiber.Fiber<void>>();
      const testScope = yield* Effect.scope;

      answerAlways(applicationFixture.ports.generations.saves, (record) => {
        if (!isReadyRecord(record)) {
          return applicationFixture.ports.generations.repository.save(record);
        }

        if (MutableRef.getAndIncrement(savesCount) === 0) {
          return Effect.gen(function* () {
            // Forked in the test's scope: a child of the first check's fiber ends with it, which interrupts the other
            // check.
            const forked = yield* Effect.forkIn(otherCheck, testScope);
            yield* Deferred.succeed(otherFiber, forked);
            yield* Deferred.await(otherAtSave);

            return yield* storageFailure;
          });
        }

        return Deferred.succeed(otherAtSave, undefined).pipe(Effect.andThen(Deferred.await(otherMaySave)), Effect.andThen(applicationFixture.ports.generations.repository.save(record)));
      });

      yield* Effect.flip(checkGeneration(app, ref));
      yield* Deferred.succeed(otherMaySave, undefined);
      const forkedCheck = yield* Deferred.await(otherFiber);
      yield* Fiber.join(forkedCheck);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      const original = yield* applicationFixture.ports.results.head(ref);
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Ready',
      );
      assert.isTrue(Option.isSome(original));
    });
  });

  it.effect('keeps the original of a generation whose result expired after a failed save until the generation is deleted', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const before = yield* storedFiles;
      answerNext(applicationFixture.ports.generations.saves, Function.constant(storageFailure));

      yield* Effect.flip(checkGeneration(app, ref));
      yield* TestClock.adjust(Duration.sum(RESULT_EXPIRY_AGE, Duration.seconds(1)));
      answerNext(applicationFixture.generator.download, expiredDownload);
      const checked = yield* checkGeneration(app, ref);
      const kept = yield* storedFiles;
      yield* app.deleteGeneration(ref);

      const after = yield* storedFiles;
      assert.strictEqual(checked.status, 'Rejected');
      assert.strictEqual(kept.length, before.length + 1);
      assert.deepStrictEqual(after, before);
    });
  });

  it.effect('removes the original of a generation whose record could not be saved with the erasure of the user’s data', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerNext(applicationFixture.ports.generations.saves, Function.constant(storageFailure));

      yield* Effect.flip(checkGeneration(app, ref));
      yield* TestClock.adjust(AFTER_ERASURE_GRACE);
      yield* app.eraseAll();

      const files = yield* storedFiles;
      assert.deepStrictEqual(files, []);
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

        return concurrentCheck.pipe(Effect.orDie, Effect.andThen(storageFailure));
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
});
