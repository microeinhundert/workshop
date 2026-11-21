import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { viewUrl } from '#tests/helpers/addresses.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';

describe('Generation history preview links', () => {
  it.effect('uses the owning draft in history image links', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;

      const history = yield* fixture.tool('compose_history', {
        draftId: ref.draftId,
      });

      const entry = yield* Effect.fromOption(Array.head(history.generations));
      assert.strictEqual(entry.viewUrl, viewUrl(ref));
    });
  });
});
