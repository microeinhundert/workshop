import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';

import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Draft overview', () => {
  it.effect('lists each draft with whether its person and scene are attached', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');

      const overview = yield* fixture.tool('compose_status');

      assert.deepStrictEqual(Array.map(overview.drafts, Struct.pick(['hasPerson', 'hasScene', 'id'])), [
        {
          hasPerson: false,
          hasScene: false,
          id: draft.id,
        },
      ]);
    });
  });
});
