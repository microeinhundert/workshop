import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { generationPhase } from '#src/features/generations/model/generation-status.ts';
import { resultCardOf } from '#tests/helpers/result-card-meta.ts';
import { preparedSurprise } from '#tests/helpers/surprise-scenario.ts';

describe('MCP server: the card of a submitted generation', () => {
  it.effect('answers compose_generate with the result card of its one generation, addressed by its draft and request', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* preparedSurprise;

      const card = yield* Effect.flatMap(fixture.call('compose_generate', ref), resultCardOf);

      assert.deepStrictEqual(
        Array.map(card.images, ({ draftId, requestId }) => {
          return {
            draftId,
            requestId,
          };
        }),
        [ref],
      );
    });
  });

  it.effect('answers compose_generate with a card whose image is still generating, which the widget tracks', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* preparedSurprise;

      const card = yield* Effect.flatMap(fixture.call('compose_generate', ref), resultCardOf);

      assert.deepStrictEqual(
        Array.map(card.images, ({ status }) => {
          return generationPhase(status);
        }),
        ['active'],
      );
    });
  });
});
