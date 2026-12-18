import { Duration, Effect, Function, Option } from 'effect';

import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';

/**
 * A Policy source whose configuration named by `--config` denies every tool call, naming the configuration, and whose
 * configuration at the repository root has no Policies.
 */
export const CONFIGURED_SOURCE = PolicySource.of({
  policiesFor: (flag: Option.Option<string>) => {
    return Effect.succeed(
      HookPolicies.of({
        policies: Option.toArray(
          Option.map(flag, (configFile): Policy => {
            return {
              events: ['PreToolUse'],
              failMode: 'closed',
              id: PolicyIdSchema.make('configured'),
              run: Function.constant(
                Effect.succeed(
                  DecisionSchema.cases.Deny.make({
                    fix: 'Use another configuration.',
                    reason: `Configured by ${configFile}.`,
                  }),
                ),
              ),
              timeout: Duration.seconds(1),
            };
          }),
        ),
      }),
    );
  },
});
