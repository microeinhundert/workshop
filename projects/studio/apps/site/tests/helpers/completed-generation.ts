import { Effect } from 'effect';

import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A fresh Studio fixture whose first generation completed, with that generation's draft and address.
 */
export const completedGeneration = Effect.gen(function* () {
  const fixture = yield* studio();
  const { draft, ref } = yield* fixture.completed;

  return {
    draft,
    fixture,
    ref,
  };
});
