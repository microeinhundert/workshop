import { Duration, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { StatusSyncOptionsSchema } from '#src/features/status-sync/model/status-sync-options.ts';

/**
 * `status-sync` (P15): `{ "use": "status-sync", "id": "status-sync", "options": { "roles": [{ "role": "in_flight",
 * "status": "In Progress" }, { "role": "first_review", "status": "In Review" }] } }` records the branch's issue before a
 * merge and after a push or a pull request created, marked ready or merged, and at a stop names the transition an issue
 * whose status lags its pull request owes, once per state. It fails open within 30 seconds of forge and tracker reads.
 */
export const STATUS_SYNC_CONSTRUCTOR = builtInConstructor({
  decide: ({ statusSyncRule }, options, entry) => {
    return statusSyncRule(options, entry);
  },
  failMode: 'open',
  matchers: Function.constant({
    events: ['PreToolUse', 'PostToolUse', 'Stop'],
    tools: ['Bash'],
  }),
  name: PolicyConstructorNameSchema.make('status-sync'),
  options: StatusSyncOptionsSchema,
  rules: () => {
    return import('#src/features/status-sync/lib/status-sync-rule.ts');
  },
  timeout: Duration.seconds(30),
});
