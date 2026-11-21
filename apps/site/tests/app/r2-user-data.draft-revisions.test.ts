import { assert, describe, it } from '@effect/vitest';
import { answerAlways } from '@studio/test-kit/scripted-operation.ts';
import { DateTime, Deferred, Effect, Fiber } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import { reviseJson } from '#tests/helpers/bucket.ts';
import { ownerAdapters } from '#tests/helpers/owner-storage.ts';
import { beforeFirstPut, type PutCall } from '#tests/helpers/put-hooks.ts';
import { draftKey, draftRecord } from '#tests/helpers/storage-keys.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Provider submission that signals its start and answers only once the test releases it. `fetch` is a Promise API, so
 * the waiting Effect is handed back to it as a Promise.
 */
const heldSubmission = (entered: Deferred.Deferred<void>, released: Deferred.Deferred<Response>) => {
  return () => {
    return Effect.runPromise(
      Effect.gen(function* () {
        yield* Deferred.succeed(entered, undefined);

        return yield* Deferred.await(released);
      }),
    );
  };
};

/**
 * Matches a conditional write to one storage key.
 */
const isConditionalWriteTo = (key: string) => {
  return (write: PutCall) => {
    return Effect.succeed(write.key === key && write.options?.onlyIf !== undefined);
  };
};

describe('Draft revisions during submission', () => {
  it.effect('keeps a draft revision saved while its submission is in flight', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.prepared;
      const entered = yield* Deferred.make<void>();
      const released = yield* Deferred.make<Response>();
      answerAlways(fixture.fetch, heldSubmission(entered, released));
      const submission = yield* Effect.forkChild(fixture.tool('compose_generate', ref));
      yield* Deferred.await(entered);

      yield* fixture.tool('compose_update', {
        draftId: draft.id,
        resolution: '4k',
      });
      yield* Deferred.succeed(
        released,
        Response.json({
          id: 'mock',
          polling_url: 'https://api.bfl.ai/result',
        }),
      );
      yield* Fiber.join(submission);

      const saved = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.strictEqual(saved.resolution, '4k');
    });
  });

  it.effect('retries submission metadata against a concurrently revised storage object', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      const key = draftKey(draft.id);

      beforeFirstPut(
        fixture.bucket,
        isConditionalWriteTo(key),
        reviseJson(fixture.bucket, draftRecord(draft.id), (record): typeof Composition.Encoded => {
          return {
            ...record,
            resolution: '4k',
          };
        }),
      );

      yield* ownerAdapters(fixture.bucket).compositions.markSubmitted(draft.id, 'request', DateTime.makeUnsafe('2026-11-18T00:00:00.000Z'));

      const saved = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.strictEqual(saved.resolution, '4k');
    });
  });
});
