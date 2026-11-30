import { Duration } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { stopCheck } from '#src/features/session/lib/stop-check.ts';
import { judgeWorkSaved } from '#src/features/work-saved/lib/work-saved.ts';
import { type WorkSavedOptions, WorkSavedOptionsSchema } from '#src/features/work-saved/model/work-saved.ts';

/**
 * How long the work-saved check may take: a few git reads per touched branch.
 */
const WORK_SAVED_TIMEOUT = Duration.seconds(30);

/**
 * The work-saved Policy's rule: a stop check of the main agent's stops, keyed by the entry's id.
 */
const workSavedRule = (options: WorkSavedOptions, id: PolicyId): PolicyRule => {
  return {
    events: ['Stop'],
    run: stopCheck({
      id,
      judge: judgeWorkSaved(options),
    }),
  };
};

/**
 * The constructor `work-saved` (P12): `{ "use": "work-saved", "id": "work-saved", "options": { "protectedBranches":
 * ["main", "release/*"], "require": ["committed", "pushed"], "skipStates": ["merge", "rebase", "cherry-pick",
 * "revert"], "remote": "origin" } }`, every option optional, blocks a stop once per state while a branch the session
 * touched holds work that is only on this machine (`judgeWorkSaved`). It fails open, since a check git cannot run
 * should not hold the agent, and an extending configuration keeps its options as they are.
 */
export const WORK_SAVED_CONSTRUCTOR = policyConstructor({
  failMode: 'open',
  make: workSavedRule,
  name: PolicyConstructorNameSchema.make('work-saved'),
  options: WorkSavedOptionsSchema,
  timeout: WORK_SAVED_TIMEOUT,
});
