import { Effect } from 'effect';

import { GitHub } from '#src/shared/api/github.ts';
import type { Deployment, WorkflowDispatch } from '#src/shared/model/github-records.ts';

/**
 * The manual run that goes on with what a Deployment records: the workflow whose run made the Deployment, on the
 * repository's default branch. A person's command starts it once it did what no job can (`approve`, `attach`).
 */
export const releaseWorkflowOf = Effect.fn('releaseWorkflowOf')(function* ({ payload }: Deployment) {
  const gitHub = yield* GitHub;
  const workflow = yield* gitHub.runWorkflow(payload.run);
  const ref = yield* gitHub.defaultBranch;

  const dispatch: WorkflowDispatch = {
    ref,
    workflow,
  };

  return dispatch;
});
