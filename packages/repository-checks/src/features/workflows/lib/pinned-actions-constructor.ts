import { checkConstructor, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect } from 'effect';

import { unpinnedActions } from '#src/features/workflows/lib/pinned-actions.ts';
import { repositoryWorkflowsAndActions } from '#src/features/workflows/lib/repository-workflows.ts';

/**
 * Builds the `pinned-actions` Check: every action and reusable workflow of another repository is used at a full
 * commit, and every Docker image by its digest; a reference into this repository (`./…`) is pinned by the commit
 * itself. It reads the steps of the repository's composite actions too.
 */
export const PINNED_ACTIONS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.map(repositoryWorkflowsAndActions(context.root), (workflows) => {
          return Array.map(unpinnedActions(workflows), (unpinned): Finding => {
            return {
              fix: 'Pin it to a full commit (`owner/repo@<40 hex digits> # v1.2.3`), or an image to its digest (`docker://image@sha256:<digest>`).',
              message: `${unpinned} is not pinned to a full commit or digest: a tag or a branch can move to other code after review.`,
              subject: unpinned,
            };
          });
        });
      },
    };
  },
  name: 'pinned-actions',
  options: NoOptionsSchema,
});
