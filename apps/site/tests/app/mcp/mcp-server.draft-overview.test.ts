import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';

import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Draft overview', () => {
  it.effect('lists each draft with whether its person and scene are attached and the stage it asks next', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');

      const overview = yield* fixture.tool('compose_status');

      assert.deepStrictEqual(Array.map(overview.drafts, Struct.pick(['hasPerson', 'hasScene', 'id', 'nextStage'])), [
        {
          hasPerson: false,
          hasScene: false,
          id: draft.id,
          nextStage: 'scene',
        },
      ]);
    });
  });
});
