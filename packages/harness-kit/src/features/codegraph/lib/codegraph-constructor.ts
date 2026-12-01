import { Array, Function } from 'effect';

import { CodeGraphOptionsSchema, codeGraphSettings } from '#src/features/codegraph/model/codegraph-context.ts';
import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The constructor `codegraph`: `{ "use": "codegraph", "id": "codegraph", "options": { "bin":
 * "node_modules/.bin/codegraph" } }` syncs, at a session start, the CodeGraph index of the checkout the session works
 * in (the payload's `cwd`, so the worktree for an agent in one) and adds the context that tells the agent to ask
 * CodeGraph first. A checkout without the `codegraph` command skips the sync with a one-line note that names the
 * install command, and a sync that fails or outlasts its deadline says why and how to sync by hand. A git checkout
 * without an index gets `codegraph init --yes` started once in the background instead, which the context says, since
 * building one takes longer than a session start may. Its timeout covers
 * the deadline its options give. It fails open, and no change of its options loosens a guardrail, since it guards
 * nothing.
 */
export const CODEGRAPH_CONSTRUCTOR = builtInConstructor({
  decide: ({ codeGraphRule }, options) => {
    return codeGraphRule(options);
  },
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  matchers: Function.constant({
    events: ['SessionStart'],
  }),
  name: PolicyConstructorNameSchema.make('codegraph'),
  options: CodeGraphOptionsSchema,
  rules: () => {
    return import('#src/features/codegraph/lib/codegraph-rule.ts');
  },
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(codeGraphSettings(options).deadline);
  },
});
