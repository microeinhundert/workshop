import { assert, describe, it } from '@effect/vitest';
import { forgetCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect } from 'effect';

import { PERSON_ROW, REPLACEMENT_ROW } from '#tests/helpers/draft-inputs.ts';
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

  it.effect('saves the face box of the replacement row and reads it back', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;

      yield* fixture.tool('compose_update', {
        boxes: [REPLACEMENT_ROW],
        draftId: draft.id,
      });

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.deepStrictEqual(read.boxes, [REPLACEMENT_ROW]);
    });
  });

  it.effect('rejects a face box on any row but the replacement row', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;

      const failure = yield* fixture.toolError('compose_update', {
        boxes: [
          {
            ...PERSON_ROW,
            faceBbox: [150, 420, 330, 580],
          },
        ],
        draftId: draft.id,
      });

      assert.strictEqual(failure.message, 'faceBbox belongs only on the person_1 replacement row (from: null)');
    });
  });
});
