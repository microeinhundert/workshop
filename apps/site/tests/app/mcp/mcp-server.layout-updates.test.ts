import { assert, describe, it } from '@effect/vitest';
import { forgetCalls } from '@studio/test-kit/scripted-operation.ts';
import { Effect } from 'effect';

import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Draft layout updates', () => {
  it.effect('rejects invalid layout updates before contacting BFL', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      forgetCalls(fixture.fetch);

      const failure = yield* fixture.toolError('compose_update', {
        boxes: [],
        draftId: draft.id,
      });

      assert.strictEqual(failure.message, 'Save 1–64 measured bounding-box rows before generating');
      assert.lengthOf(fixture.requests('bfl.ai'), 0);
    });
  });
});
