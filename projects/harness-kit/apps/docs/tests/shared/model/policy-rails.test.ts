import { assert, describe, it } from '@effect/vitest';
import { Array, Number } from 'effect';

import { RAILS } from '#src/shared/model/policy-rails.ts';
import { POLICY_AREAS } from '#src/shared/model/reference/policy-areas.ts';

describe('RAILS', () => {
  it('carries every built-in Policy of the areas once, dealt over five rails of near-equal length', () => {
    const carried = Array.flatten(RAILS);
    const lengths = Array.map(RAILS, Array.length);

    const names = Array.flatMap(POLICY_AREAS, (area) => {
      return area.policies;
    });

    assert.sameMembers([...carried], names);
    assert.strictEqual(Array.length(RAILS), 5);
    assert.isAtMost(Number.ReducerMax.combineAll(lengths) - Number.ReducerMin.combineAll(lengths), 1);
  });
});
