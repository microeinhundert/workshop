import { Effect, Option } from 'effect';

import { rootOf } from '#src/features/workspaces/api/workspace-manifests.ts';
import { shippedWorkflow, WORKFLOW_COPY, workflowCopy, writeWorkflowCopy } from '#src/shared/api/shipped-workflow.ts';

/**
 * Writes the workflow this release of release-kit ships as the copy of the repository a folder lies in
 * ({@link WORKFLOW_COPY}), which the thin workflows call, where it is missing or differs; what it did, none where the
 * copy already was the one shipped. It reads only the root manifest and the workflow's files, never a workspace's
 * manifest or GitHub.
 */
export const settleWorkflowCopy = Effect.fn('settleWorkflowCopy')(function* (folder: string) {
  const root = yield* rootOf(folder);
  const shipped = yield* shippedWorkflow();
  const copy = yield* workflowCopy(root);

  if (Option.contains(copy, shipped)) {
    return Option.none<string>();
  }

  yield* writeWorkflowCopy(root, shipped);

  return Option.some(`Wrote the workflow the installed release-kit ships to \`${WORKFLOW_COPY}\`: commit it, and call it from the thin workflow as \`uses: ./${WORKFLOW_COPY}\`.`);
});

/**
 * `workflow`: {@link settleWorkflowCopy} for the repository a folder lies in, as one line for the person who ran it,
 * saying so where the copy already was the one shipped.
 */
export const workflowCopyLine = Effect.fn('workflowCopyLine')(function* (folder: string) {
  const written = yield* settleWorkflowCopy(folder);

  return Option.getOrElse(written, () => {
    return `\`${WORKFLOW_COPY}\` is already the workflow the installed release-kit ships.`;
  });
});
