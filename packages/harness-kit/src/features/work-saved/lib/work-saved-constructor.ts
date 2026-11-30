import { Duration, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { WorkSavedOptionsSchema } from '#src/features/work-saved/model/work-saved.ts';

/**
 * How long the work-saved check may take: a few git reads per touched branch.
 */
const WORK_SAVED_TIMEOUT = Duration.seconds(30);

/**
 * The constructor `work-saved` (P12): `{ "use": "work-saved", "id": "work-saved", "options": { "protectedBranches":
 * ["main", "release/*"], "require": ["committed", "pushed"], "skipStates": ["merge", "rebase", "cherry-pick",
 * "revert"], "remote": "origin" } }`, every option optional, blocks a stop once per state while a branch the session
 * touched holds work that is only on this machine (`judgeWorkSaved`, through `work-saved-rule.ts`). It fails open,
 * since a check git cannot run should not hold the agent, and an extending configuration keeps its options as they are.
 */
export const WORK_SAVED_CONSTRUCTOR = builtInConstructor({
  decide: ({ workSavedRule }, options, entry) => {
    return workSavedRule(options, entry);
  },
  failMode: 'open',
  matchers: Function.constant({
    events: ['Stop'],
  }),
  name: PolicyConstructorNameSchema.make('work-saved'),
  options: WorkSavedOptionsSchema,
  rules: () => {
    return import('#src/features/work-saved/lib/work-saved-rule.ts');
  },
  timeout: WORK_SAVED_TIMEOUT,
});
