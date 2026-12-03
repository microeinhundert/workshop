import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { POLICY_AREAS, type PolicyArea, unknownPolicies, unplacedPolicies } from '#src/shared/model/reference/policy-areas.ts';
import { REFERENCE_FIXTURE } from '#tests/helpers/reference-fixture.ts';

/**
 * An area holding the fixture's one Policy.
 */
const AREA: PolicyArea = {
  guards: 'checks run twice at once',
  guide: 'policies/gates',
  policies: ['gate'],
  title: 'Gates',
};

describe('policy areas', () => {
  it('names the built-in Policies no area holds', () => {
    assert.deepStrictEqual(unplacedPolicies(REFERENCE_FIXTURE, []), ['gate']);
    assert.deepStrictEqual(unplacedPolicies(REFERENCE_FIXTURE, [AREA]), []);
  });

  it('names what an area holds that is no Policy of the kit, with the area', () => {
    assert.deepStrictEqual(
      unknownPolicies(REFERENCE_FIXTURE, [
        {
          ...AREA,
          policies: ['gate', 'gone'],
        },
      ]),
      ['Gates: gone'],
    );
  });

  it('places every Policy in one area at most', () => {
    const placed = Array.flatMap(POLICY_AREAS, (area) => {
      return area.policies;
    });

    assert.deepStrictEqual(Array.dedupe(placed), placed);
  });
});
