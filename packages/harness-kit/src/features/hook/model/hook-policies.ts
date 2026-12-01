import { Context } from 'effect';

import type { Policy } from '#src/features/hook/model/policy.ts';

/**
 * The Policies a hook call runs, in the order they are configured, which is the order their Decisions merge in.
 */
export interface HookPolicyList {
  readonly policies: readonly Policy[];
}

/**
 * The port through which the hook command gets its Policies; the command line provides it at its composition root.
 * Each Policy comes with the services its `run` needs already provided.
 */
export class HookPolicies extends Context.Service<HookPolicies, HookPolicyList>()('@microeinhundert/harness-kit/features/hook/model/hook-policies/HookPolicies') {}
