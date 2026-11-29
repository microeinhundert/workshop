import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Array, Effect, Layer, Option, Stream } from 'effect';

import { GenerationProgress, GroupProgress } from '#src/features/generations/client/progress-queries.ts';
import { requestedGroup, submitted } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The progress queries over the in-process Studio RPC client.
 */
const queriesLayer = Layer.mergeAll(GenerationProgress.layer, GroupProgress.layer).pipe(Layer.provideMerge(studioClientLayer));

layer(queriesLayer, {
  buildPerTest: true,
})('Progress queries', (it) => {
  it.effect('streams a group’s state until it stops polling', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(1);
      const groupProgress = yield* GroupProgress;

      const states = yield* Stream.runCollect(groupProgress(address));

      const settled = Option.map(Array.last(states), (state) => {
        return [state.counts.ready, state.polling.continuePolling];
      });

      assertSome(settled, [1, false]);
    });
  });

  it.effect('streams a generation’s progress until it is ready', () => {
    return Effect.gen(function* () {
      const { ref } = yield* submitted;
      const generationProgress = yield* GenerationProgress;

      const outcomes = yield* Stream.runCollect(generationProgress(ref));

      const settled = Option.map(Array.last(outcomes), (outcome) => {
        return outcome.polling.continuePolling;
      });

      assert.isTrue(Array.isReadonlyArrayNonEmpty(outcomes));
      assertSome(settled, false);
    });
  });
});
