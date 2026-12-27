// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { worktreeCheckPending } from '#src/features/session/lib/worktree-check-pending.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';
import { WORKTREE_CHECK_MATCHERS } from '#src/features/session/model/worktree-check-matchers.ts';
import { WorktreeHealthOptionsSchema, worktreeHealthSettings } from '#src/features/worktree/model/worktree-health-options.ts';

/**
 * The constructor `worktree-health`: `{ "use": "worktree-health", "id": "worktree-health", "options": { "lowDisk": "10
 * GiB" } }` warns at a session start, and at the first Bash or editing call from a linked worktree (an agent's, which
 * gets no session start), when the worktree the call works in (the payload's `cwd`) is neither at the main checkout's
 * HEAD nor a descendant of it, naming the `git merge --ff-only` that brings it up, and when the disk holding it has
 * less free space than the limit, listing the other worktrees' `node_modules` with their sizes and the commands that
 * clear them, and when its `node_modules` lacks the `package.json` of a package the lockfile asks for (an install
 * killed half-way), saying to install again. A healthy checkout adds nothing, and a check that cannot finish says why.
 * It fails open, and no change of its options loosens a guardrail, since it guards nothing.
 */
export const WORKTREE_HEALTH_CONSTRUCTOR = builtInConstructor({
  admits: (_options, entry) => {
    return worktreeCheckPending(entry.id);
  },
  decide: ({ worktreeHealthRule }, options, entry) => {
    return worktreeHealthRule(options, entry.id);
  },
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  matchers: Function.constant(WORKTREE_CHECK_MATCHERS),
  name: 'worktree-health',
  options: WorktreeHealthOptionsSchema,
  rules: () => {
    return import('#src/features/worktree/lib/worktree-health-rule.ts');
  },
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(worktreeHealthSettings(options).deadline);
  },
});
