import { assert, describe, it } from '@effect/vitest';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Deferred, Effect, Fiber } from 'effect';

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
});
