import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Draft layout updates', () => {
  it.effect('rejects invalid layout updates before contacting BFL', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      fixture.fetch.mockClear();
      const failure = yield* fixture.toolError('compose_update', { boxes: [], draft_id: draft.id });
      expect(failure.message).toBe('Save 1–64 measured bounding-box rows before generating');
      expect(fixture.requests('bfl.ai')).toHaveLength(0);
    });
  });
});
