import { type ConfigFailure, withFixLine } from '@microeinhundert/kit-foundation';
import { Duration, Effect } from 'effect';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';

/**
 * The id of the Policy that shows a broken configuration's problem.
 */
const BROKEN_CONFIG_NOTICE_ID = PolicyIdSchema.make('harness-config-notice');

/**
 * How long the broken configuration's notice may take; it decides on the call alone.
 */
const BROKEN_CONFIG_NOTICE_TIMEOUT = Duration.seconds(1);

/**
 * The Policies a hook runs when its configuration cannot be used, in place of the configured ones: one that fails open
 * and shows the problem with its fix at a session start and with every prompt. It decides no tool call and no stop: the
 * native permission rules and the sandbox `settings sync` wrote keep guarding the session, which Claude Code enforces
 * whether or not the configuration loads, so a broken configuration costs its Policies and never the session.
 */
export const brokenConfigPolicies = (failure: ConfigFailure): readonly Policy[] => {
  const notice = DecisionSchema.cases.Context.make({
    text: withFixLine(failure),
  });

  return [
    {
      events: ['SessionStart', 'UserPromptSubmit'],
      failMode: 'open',
      id: BROKEN_CONFIG_NOTICE_ID,
      run: () => {
        return Effect.succeed(notice);
      },
      timeout: BROKEN_CONFIG_NOTICE_TIMEOUT,
    },
  ];
};
