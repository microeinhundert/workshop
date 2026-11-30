import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Function, Layer, Option } from 'effect';

import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { fixedHookPolicies, fixedPolicySource } from '#src/features/testing/lib/fixed-policies.ts';

/**
 * A stand-in Policy that allows every prompt.
 */
const ALLOW_PROMPTS: Policy = {
  events: ['UserPromptSubmit'],
  failMode: 'open',
  id: PolicyIdSchema.make('allow-prompts'),
  run: Function.constant(Effect.succeed(DecisionSchema.cases.Allow.make({}))),
  timeout: Duration.seconds(1),
};

layer(Layer.merge(fixedHookPolicies([ALLOW_PROMPTS]), fixedPolicySource([ALLOW_PROMPTS])))('Fixed policies', (it) => {
  it.effect('give the hook the given Policies, whatever configuration is named', () => {
    return Effect.gen(function* () {
      const hookPolicies = yield* HookPolicies;
      const policySource = yield* PolicySource;

      const sourced = yield* policySource.policiesFor(Option.some('/nowhere/harness.config.ts'));

      assert.deepStrictEqual([hookPolicies.policies, sourced.policies], [[ALLOW_PROMPTS], [ALLOW_PROMPTS]]);
    });
  });
});
