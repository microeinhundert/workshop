import { type ConfigFailure, withFixLine } from '@microeinhundert/kit-foundation';
import { Duration, Effect } from 'effect';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';

/**
 * The id messages name the broken configuration's Policy by.
 */
export const BROKEN_CONFIG_POLICY_ID = PolicyIdSchema.make('harness-config');

/**
 * How long the broken configuration's Policy may take; it decides on the failure alone.
 */
const BROKEN_CONFIG_TIMEOUT = Duration.seconds(1);

/**
 * The Policy a hook runs when its configuration cannot be used, in place of the configured ones: it shows the problem
 * and its fix at a session start and with a prompt, and lets every tool call and stop through.
 */
export const brokenConfigPolicies = (failure: ConfigFailure): readonly Policy[] => {
  return [
    {
      events: ['SessionStart', 'UserPromptSubmit'],
      failMode: 'open',
      id: BROKEN_CONFIG_POLICY_ID,
      run: () => {
        return Effect.succeed(
          DecisionSchema.cases.Context.make({
            text: withFixLine(failure),
          }),
        );
      },
      timeout: BROKEN_CONFIG_TIMEOUT,
    },
  ];
};
