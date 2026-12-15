import { assert, layer } from '@effect/vitest';
import { answerAlways, answerNext, structuredLogs } from '@microeinhundert/test-kit';
import { Array, DateTime, Duration, Effect, Function, Layer, Option, Predicate } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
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

layer(Layer.merge(applicationLayer, structuredLogs), {
  buildPerTest: true,
})('The original of a check whose record could not be saved', (it) => {
  it.effect('is kept while the record that stands is still pending', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const before = yield* storedFiles;
      answerNext(applicationFixture.ports.generations.saves, Function.constant(storageFailure));

      yield* Effect.flip(checkGeneration(app, ref));

      const after = yield* storedFiles;
      assert.strictEqual(after.length, before.length + 1);
    });
  });

  it.effect('is removed when the record is gone', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const before = yield* storedFiles;

      answerNext(applicationFixture.ports.generations.saves, () => {
        answerNext(applicationFixture.ports.generations.reads, Function.constant(Effect.succeedNone));

        return storageFailure;
      });

      yield* Effect.flip(checkGeneration(app, ref));

      const after = yield* storedFiles;
      assert.deepStrictEqual(after, before);
    });
  });

  it.effect('is removed when a deletion tombstone stands', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const before = yield* storedFiles;
      const pending = yield* applicationFixture.ports.generations.get(ref);
      const now = yield* DateTime.now;

      const tombstone = pending.pipe(
        Option.filter(isSingleGeneration),
        Option.map((generation) => {
          return generation.delete(now);
        }),
      );

      answerNext(applicationFixture.ports.generations.saves, () => {
        answerNext(applicationFixture.ports.generations.reads, Function.constant(Effect.succeed(tombstone)));

        return storageFailure;
      });

      yield* Effect.flip(checkGeneration(app, ref));

      const after = yield* storedFiles;
      assert.deepStrictEqual(after, before);
    });
  });

  it.effect('is kept when the record that stands cannot be read', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const before = yield* storedFiles;

      answerNext(applicationFixture.ports.generations.saves, () => {
        answerNext(applicationFixture.ports.generations.reads, Function.constant(storageFailure));

        return storageFailure;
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

  it.effect('answers not found for a generation erased meanwhile whose original could not be removed', () => {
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
