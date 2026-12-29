import { Effect } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { worktreeFirstCallRule } from '#src/features/session/lib/worktree-first-call.ts';
import { type WorkspaceLinksOptions, workspaceLinksSettings } from '#src/features/workspace/model/workspace-links-options.ts';
import { uncheckedContext } from '#src/features/workspace/model/workspace-links.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * The check of a checkout's workspace packages, which detects the package manager
 * and reads every manifest, loaded when a check runs: the rule itself loads on
 * every tool call it screens, most of which a worktree's mark lets through at once.
 */
const linkChecks = loadChunk(() => {
  return import('#src/features/workspace/lib/workspace-link-contexts.ts');
});

/**
 * The workspace-links Policy's rule for the given options and entry id: at a session start, and at the first tool call
 * from a linked worktree (`worktreeFirstCallRule`), checks that the checkout loads its own workspace packages.
 */
export const workspaceLinksRule = (options: WorkspaceLinksOptions, id: PolicyId): RuleRun => {
  const settings = workspaceLinksSettings(options);

  return worktreeFirstCallRule(
    {
      check: (root) => {
        return Effect.flatMap(linkChecks, ({ checkedContexts }) => {
          return checkedContexts(root, settings);
        });
      },
      unchecked: uncheckedContext(settings.installCommand),
    },
    settings.deadline,
    id,
  );
};
