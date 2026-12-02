import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { glancePages, POLICY_AREAS, type PolicyArea, unplacedPolicies } from '#src/shared/model/reference/policy-glance.ts';
import { REFERENCE_FIXTURE } from '#tests/helpers/reference-fixture.ts';

/**
 * An area of the fixture's one Policy, with braces and quotes MDX must not read as an expression.
 */
const AREA: PolicyArea = {
  guards: 'checks run {twice} at "once"',
  page: 'gates',
  policies: ['gate'],
};

describe('policy glance', () => {
  it.effect("writes each area's card under its own heading, from the constructors' defaults", () => {
    return Effect.gen(function* () {
      const pages = yield* glancePages(REFERENCE_FIXTURE, [AREA]);

      assert.deepStrictEqual(pages, [
        {
          file: '../policy-glance/gates.mdx',
          text: '## At a glance\n\n<PolicyGlance guards={"checks run {twice} at \\"once\\""} policies={[{"agentTypes":["verifier"],"events":null,"failMode":"closed","name":"gate","onByDefault":false,"timeout":"1s","tools":["Bash"]}]} />\n',
        },
      ]);
    });
  });

  it.effect('fails on an area that names a Policy the kit does not have', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        glancePages(REFERENCE_FIXTURE, [
          {
            ...AREA,
            policies: ['gate', 'gone'],
          },
        ]),
      );

      assert.strictEqual(failure.message, 'The Policy area gates names gone, which is no built-in Policy of the kit.');
    });
  });

  it('names the built-in Policies no area holds, besides the external one', () => {
    assert.deepStrictEqual(unplacedPolicies(REFERENCE_FIXTURE, []), ['gate']);
    assert.deepStrictEqual(unplacedPolicies(REFERENCE_FIXTURE, [AREA]), []);
  });

  it('places every Policy on one page at most', () => {
    const placed = Array.flatMap(POLICY_AREAS, (area) => {
      return area.policies;
    });

    assert.deepStrictEqual(Array.dedupe(placed), placed);
  });
});
