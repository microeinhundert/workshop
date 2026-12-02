import { Effect, Function, Layer } from 'effect';

import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';

/**
 * A fake `HookPolicies` for tests: the given Policies, in the order their Decisions merge in.
 */
export const fixedHookPolicies = (policies: readonly Policy[]) => {
  return Layer.succeed(
    HookPolicies,
    HookPolicies.of({
      policies,
    }),
  );
};

/**
 * A fake `PolicySource` for tests: the given Policies, whatever configuration `--config` names, and no file read.
 */
export const fixedPolicySource = (policies: readonly Policy[]) => {
  return Layer.succeed(
    PolicySource,
    PolicySource.of({
      policiesFor: Function.constant(
        Effect.succeed(
          HookPolicies.of({
            policies,
          }),
        ),
      ),
    }),
  );
};
