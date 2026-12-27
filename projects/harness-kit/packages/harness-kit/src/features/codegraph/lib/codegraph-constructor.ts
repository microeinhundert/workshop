// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array } from 'effect';

import { CodeGraphOptionsSchema, codeGraphSettings } from '#src/features/codegraph/model/codegraph-options.ts';
import { CODEGRAPH_EXPLORE_TOOL } from '#src/features/codegraph/model/codegraph-refusals.ts';
import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The constructor `codegraph`: `{ "use": "codegraph", "id": "codegraph", "options": { "bin":
 * "node_modules/.bin/codegraph" } }` syncs, at a session start, the CodeGraph index of the checkout the session works
 * in (the payload's `cwd`, so the worktree for an agent in one) and adds the context that tells the agent to ask
 * CodeGraph first. A checkout without the `codegraph` command skips the sync with a one-line note that names the
 * install command, and a sync that fails or outlasts its deadline says why and how to sync by hand. A git checkout
 * without an index gets `codegraph init --yes` started once in the background instead, which the context says, since
 * building one takes longer than a session start may. On a call of the `codegraph_explore` MCP tool from an agent in
 * another checkout than the session's (a git worktree), whose server answers from the session's checkout, it refuses
 * a call without that checkout's `projectPath`, and gets the checkout its own index: built in the background, the call
 * refused until it is, or synced before the call, since no server watches it. With `syncAtStop` (off by default) it
 * also syncs the index at a stop of a session that touched files, at most once per `debounceMillis`
 * (`codeGraphStopSync`), and never holds the stop. Its timeout covers
 * the deadline its options give. It fails open, and no change of its options loosens a guardrail, since it guards
 * nothing.
 */
export const CODEGRAPH_CONSTRUCTOR = builtInConstructor({
  decide: ({ codeGraphRule }, options, entry) => {
    return codeGraphRule(options, entry);
  },
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  matchers: (options) => {
    return {
      events: codeGraphSettings(options).syncAtStop ? ['PreToolUse', 'SessionStart', 'Stop'] : ['PreToolUse', 'SessionStart'],
      tools: [CODEGRAPH_EXPLORE_TOOL],
    };
  },
  name: 'codegraph',
  options: CodeGraphOptionsSchema,
  rules: () => {
    return import('#src/features/codegraph/lib/codegraph-rule.ts');
  },
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(codeGraphSettings(options).deadline);
  },
});
