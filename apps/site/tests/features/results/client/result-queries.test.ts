import { assert, layer } from '@effect/vitest';
import { Effect, Layer } from 'effect';

import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The result query over the in-process Studio RPC client.
 */
const queriesLayer = ResultInfo.layer.pipe(Layer.provideMerge(studioClientLayer));

/**
 * The address of a generation nobody made.
 */
const UNKNOWN_REF = {
  draftId: DraftIdSchema.make('missing-draft'),
  requestId: RequestIdSchema.make('missing-request'),
};

layer(queriesLayer, {
  buildPerTest: true,
})('Result queries', (it) => {
  it.effect('reads a finished generation’s details', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const resultInfo = yield* ResultInfo;

      const info = yield* resultInfo(ref);

      assert.strictEqual(info.requestId, ref.requestId);
    });
  });

  it.effect('fails with the typed Studio failure for a generation nobody made', () => {
    return Effect.gen(function* () {
      const resultInfo = yield* ResultInfo;

      const failure = yield* Effect.flip(resultInfo(UNKNOWN_REF));

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });
});
