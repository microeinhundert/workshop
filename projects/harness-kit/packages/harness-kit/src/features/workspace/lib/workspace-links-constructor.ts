// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { worktreeCheckPending } from '#src/features/session/lib/worktree-check-pending.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';
import { WORKTREE_CHECK_MATCHERS } from '#src/features/session/model/worktree-check-matchers.ts';
import { WorkspaceLinksOptionsSchema, workspaceLinksSettings } from '#src/features/workspace/model/workspace-links-options.ts';

/**
 * The constructor `workspace-links`: `{ "use": "workspace-links", "id": "workspace-links", "options": { "scope":
 * "@acme/" } }` warns at a session start, and at the first Bash or editing call from a linked worktree (an agent's,
 * which gets no session start), when the checkout the call works in (the payload's `cwd`) would load
 * another checkout's packages: its `node_modules` is a link into another folder, or one of its workspace packages
 * resolves, as Node finds it, to a folder other than its own or to none, as in a git worktree without its own
 * `node_modules`. It tells the agent to run the install command there. A checkout that loads its own packages adds
 * nothing, and a check that cannot finish says why. It fails open, and no change of its options loosens a guardrail,
 * since it guards nothing.
 */
export const WORKSPACE_LINKS_CONSTRUCTOR = builtInConstructor({
  admits: (_options, entry) => {
    return worktreeCheckPending(entry.id);
  },
  decide: ({ workspaceLinksRule }, options, entry) => {
    return workspaceLinksRule(options, entry.id);
  },
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  matchers: Function.constant(WORKTREE_CHECK_MATCHERS),
  name: 'workspace-links',
  options: WorkspaceLinksOptionsSchema,
  rules: () => {
    return import('#src/features/workspace/lib/workspace-links-rule.ts');
  },
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(workspaceLinksSettings(options).deadline);
  },
});
