import { assert, describe, it } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { answerAlways, answerNext, recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { encodeJson } from '@studio/test-kit/wire.ts';
import { Effect, Function } from 'effect';

import { SaveOutcomeSchema, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import { OperationError, StorageConflictError } from '#src/shared/model/studio-failures.ts';
import { generation } from '#tests/helpers/generation-records.ts';
import { ownerAdapters } from '#tests/helpers/owner-storage.ts';
import { type ScriptedBucket, scriptedBucket } from '#tests/helpers/scripted-bucket.ts';

/**
 * The stored form of the saved generation after a concurrent deletion.
 */
const TOMBSTONE = encodeJson({
  created: '2026-01-01T00:00:00.000Z',
  draftId: 'draft',
  requestId: 'request',
  resolution: '2k',
  status: 'Deleted',
});

/**
 * Makes every write lose to a concurrent deletion: it stores the tombstone and reports a conditional conflict.
 */
const losingToDeletion = (bucket: ScriptedBucket, tombstone: string) => {
  answerAlways(bucket.puts, (key) => {
    return bucket.stored.put(key, tombstone).then(() => {
      return null;
    });
  });
};

describe('Conditional generation writes', () => {
  it.effect('bounds conditional conflicts to four attempts', () => {
    return Effect.gen(function* () {
      const bucket = scriptedBucket();
      answerAlways(bucket.puts, Function.constant(Promise.resolve(null)));

      const failure = yield* Effect.flip(ownerAdapters(bucket).generations.save(generation('Pending')));

      assertInstanceOf(failure, StorageConflictError);
      assert.lengthOf(recordedCalls(bucket.puts), 4);
    });
  });

  it.effect('can save after a transient conditional conflict', () => {
    return Effect.gen(function* () {
      const bucket = scriptedBucket();
      answerNext(bucket.puts, Function.constant(Promise.resolve(null)));

      const outcome = yield* ownerAdapters(bucket).generations.save(generation('Pending'));

      assert.deepStrictEqual(outcome, WRITTEN);
    });
  });

  it.effect('does not retry ordinary storage failures', () => {
    return Effect.gen(function* () {
      const bucket = scriptedBucket();
      answerAlways(bucket.puts, () => {
        return Promise.reject(new Error('Storage unavailable'));
      });

      const failure = yield* Effect.flip(ownerAdapters(bucket).generations.save(generation('Pending')));

      assertInstanceOf(failure, OperationError);
      assert.lengthOf(recordedCalls(bucket.puts), 1);
    });
  });

  it.effect('does not replace a tombstone when retrying a conditional conflict', () => {
    return Effect.gen(function* () {
      const bucket = scriptedBucket();
      const tombstone = yield* TOMBSTONE;
      losingToDeletion(bucket, tombstone);

      const outcome = yield* ownerAdapters(bucket).generations.save(generation('Pending'));

      assert.isTrue(SaveOutcomeSchema.guards.Deleted(outcome));
      assert.lengthOf(recordedCalls(bucket.puts), 1);
    });
  });
});
