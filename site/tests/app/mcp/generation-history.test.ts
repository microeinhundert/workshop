import { describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { viewUrl } from '#tests/helpers/addresses.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Generation history preview links', () => {
  it.effect('uses the owning draft in history image links', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const history = yield* fixture.tool('compose_history', { draft_id: ref.draft_id });
      const entry = yield* Effect.fromOption(Array.head(history.generations));
      expect(entry.view_url).toBe(viewUrl(ref));
    });
  });
});
