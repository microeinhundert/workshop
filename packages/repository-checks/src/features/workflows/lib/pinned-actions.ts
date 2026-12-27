import { Array, Option, Result } from 'effect';

import { jobLabel, jobsOf, stepsOf } from '#src/features/workflows/lib/workflow-jobs.ts';
import type { NamedWorkflow, WorkflowJob } from '#src/features/workflows/model/workflow.ts';

/**
 * A reference that pins what a job or step uses: another repository's action at a full commit, something of this
 * repository (`./…`, which the commit itself pins), or a Docker image by its digest.
 */
const PINNED_REFERENCES = [/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/u, /^\.\//u, /^docker:\/\/[\w./-]+(?::[\w.-]+)?@sha256:[0-9a-f]{64}$/u];

/**
 * Whether a `uses:` reference is pinned.
 */
const isPinned = (reference: string) => {
  return Array.some(PINNED_REFERENCES, (pinned) => {
    return pinned.test(reference);
  });
};

/**
 * The `uses:` references of a job: the workflow it calls and the action of each step.
 */
const usedReferences = (job: WorkflowJob): readonly string[] => {
  const steps = Array.map(stepsOf(job), (step) => {
    return Option.fromNullishOr(step.uses);
  });

  return Array.getSomes([Option.fromNullishOr(job.uses), ...steps]);
};

/**
 * Every action, reusable workflow and image the workflows use that is not pinned to a full commit (or an image's
 * digest), each as `<file> <job>: <reference>`; a tag or a branch can move to other code after review.
 */
export const unpinnedActions = (workflows: readonly NamedWorkflow[]): readonly string[] => {
  return Array.flatMap(jobsOf(workflows), (named) => {
    return Array.filterMap(usedReferences(named.job), (reference) => {
      if (isPinned(reference)) {
        return Result.failVoid;
      }

      return Result.succeed(`${jobLabel(named)}: ${reference}`);
    });
  });
};
