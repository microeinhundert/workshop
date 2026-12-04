import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, pipe, Result, String, Tuple } from 'effect';

import { job, jobNames, lineGroups, workflowTexts } from '#tests/helpers/repository-workflows.ts';

/**
 * The jobs a job's `needs:` names, written as one name or as a list.
 */
const jobNeeds = (jobText: string): readonly string[] => {
  return pipe(
    lineGroups(jobText, /\n {4}needs: \[?(?<needs>[\w, -]+)\]?\n/u),
    Option.flatMapNullishOr(({ needs }) => {
      return needs;
    }),
    Option.map(String.split(',')),
    Option.getOrElse(Array.empty<string>),
    Array.map(String.trim),
  );
};

/**
 * The jobs a job runs after, directly or through the jobs it needs.
 */
const jobAncestors = (workflow: string, name: string): readonly string[] => {
  const needs = jobNeeds(job(workflow, name));

  return Array.dedupe([
    ...needs,
    ...Array.flatMap(needs, (need) => {
      return jobAncestors(workflow, need);
    }),
  ]);
};

/**
 * Whether a job is skipped when the push run of the workflow it stands in for already succeeded for the commit.
 */
const skippedOnReuse = (jobText: string) => {
  return String.includes(jobText, ".outputs.conclusion != 'success'");
};

/**
 * Whether a job runs after a job that is skipped when an earlier run already succeeded.
 */
const followsSkippedJob = (workflow: string, name: string) => {
  return Array.some(jobAncestors(workflow, name), (ancestor) => {
    return skippedOnReuse(job(workflow, ancestor));
  });
};

/**
 * The jobs of a workflow that run after a job skipped for an earlier successful run, named with their workflow.
 */
const reuseFollowers = ([file, workflow]: readonly [file: string, workflow: string]) => {
  return Array.filterMap(jobNames(workflow), (name) => {
    if (!followsSkippedJob(workflow, name)) {
      return Result.failVoid;
    }

    return Result.succeed(Tuple.make(`${file} ${name}`, job(workflow, name)));
  });
};

/**
 * The condition that keeps a job from being skipped after a skipped job: it checks the status itself.
 */
const STATUS_CHECK = 'if: ${{ !failure() && !cancelled()';

layer(NodeServices.layer)('Release job conditions', (it) => {
  it.effect('run each job that follows a verification skipped for an earlier successful run, since GitHub skips a job after a skipped one unless its condition checks the status itself', () => {
    return Effect.gen(function* () {
      const workflows = yield* workflowTexts();

      const followers = Array.flatMap(workflows, reuseFollowers);

      const unchecked = Array.filterMap(followers, ([follower, followerJob]) => {
        if (String.includes(followerJob, STATUS_CHECK)) {
          return Result.failVoid;
        }

        return Result.succeed(follower);
      });

      assert.includeMembers(Array.map(followers, Tuple.get(0)), ['harness-kit-release.yml package', 'harness-kit-release.yml publish']);
      assert.deepStrictEqual(unchecked, []);
    });
  });
});
