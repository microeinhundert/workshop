import { Effect } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { worktreeFirstCallRule } from '#src/features/session/lib/worktree-first-call.ts';
import { type WorktreeHealthOptions, worktreeHealthSettings } from '#src/features/worktree/model/worktree-health-options.ts';
import { uncheckedWorktreeContext } from '#src/features/worktree/model/worktree-health.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * The checks of a worktree, which run git, `df` and `du`, loaded when a check runs: the rule itself loads on every tool
 * call it screens, most of which a worktree's mark lets through at once.
 */
const worktreeChecks = loadChunk(() => {
  return import('#src/features/worktree/lib/worktree-contexts.ts');
});

/**
 * The worktree-health Policy's rule for the given options and entry id: at a session start, and at the first tool call
 * from a linked worktree (`worktreeFirstCallRule`), checks that the worktree is based on the main checkout's HEAD and
 * that its disk has room for an install and its `node_modules` is not half installed, with a context for each problem.
 */
export const worktreeHealthRule = (options: WorktreeHealthOptions, id: PolicyId): RuleRun => {
  const settings = worktreeHealthSettings(options);

  return worktreeFirstCallRule(
    {
      check: (root) => {
        return Effect.flatMap(worktreeChecks, ({ worktreeContexts }) => {
          return worktreeContexts(root, settings);
        });
      },
      unchecked: uncheckedWorktreeContext,
    },
    settings.deadline,
    id,
  );
};
