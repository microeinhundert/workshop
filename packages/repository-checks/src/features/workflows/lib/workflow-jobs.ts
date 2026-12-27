import { Array, Record } from 'effect';

import type { NamedWorkflow, WorkflowJob, WorkflowStep } from '#src/features/workflows/model/workflow.ts';

/**
 * A job of a workflow, with the workflow's file name and the job's name.
 */
export interface NamedJob {
  readonly file: string;
  readonly job: WorkflowJob;
  readonly name: string;
}

/**
 * Every job of the given workflows, in the order the files and their jobs are given.
 */
export const jobsOf = (workflows: readonly NamedWorkflow[]): readonly NamedJob[] => {
  return Array.flatMap(workflows, ([file, workflow]) => {
    return Array.map(Record.toEntries(workflow.jobs), ([name, job]) => {
      return {
        file,
        job,
        name,
      };
    });
  });
};

/**
 * The steps of a job, none for a job that calls a workflow.
 */
export const stepsOf = (job: WorkflowJob): readonly WorkflowStep[] => {
  return job.steps ?? [];
};

/**
 * Where a finding is: the workflow's file and the job's name (`ci.yml tasks`).
 */
export const jobLabel = ({ file, name }: NamedJob) => {
  return `${file} ${name}`;
};
