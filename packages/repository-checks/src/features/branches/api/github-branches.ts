import { PROCESS_GRACE, ToolFailed, unfinishedReport } from '@microeinhundert/effect-kit';
import { ghRun } from '@microeinhundert/git';
import { Array, Duration, Effect, pipe, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { type Branch, BranchPullRequestSchema, BranchSchema } from '#src/features/branches/model/merged-branches.ts';
import { entriesWith, listOf } from '#src/shared/api/github-lists.ts';

/**
 * How long GitHub's command line may take to delete one branch.
 */
const DEADLINE = Duration.seconds(30);

/**
 * Reads branches.
 */
const readBranches = listOf(BranchSchema);

/**
 * Reads pull requests.
 */
const readPullRequests = listOf(BranchPullRequestSchema);

/**
 * The branches of a repository (`owner/name`) that no rule of GitHub protects.
 */
export const unprotectedBranches = (repository: string) => {
  return readBranches(repository, {
    filter: `${entriesWith('commit', 'name', 'protected')} | select(.protected | not) | {commit: .commit.sha, name}`,
    path: 'branches?per_page=100',
  });
};

/**
 * The pull requests of a repository, open and closed. One from a fork is left
 * out: its branch is not the repository's, though it can have the same name.
 */
export const branchPullRequests = (repository: string) => {
  return readPullRequests(repository, {
    filter: `${entriesWith('base', 'head', 'merged_at', 'state')} | select(.head.repo.full_name == .base.repo.full_name) | {
      base: .base.ref,
      commit: .head.sha,
      head: .head.ref,
      isMerged: (.merged_at != null),
      isOpen: (.state == "open"),
      number
    }`,
    path: 'pulls?state=all&per_page=100',
  });
};

/**
 * Deletes a branch of a repository. Fails with `ToolFailed` where GitHub does not.
 */
export const deleteBranch = Effect.fn('deleteBranch')(function* (repository: string, { name }: Branch) {
  const reference = pipe(name, String.split('/'), Array.map(encodeURIComponent), Array.join('/'));

  const { exitCode, stderr } = yield* ghRun(
    {
      args: ['api', '--method', 'DELETE', `repos/${repository}/git/refs/heads/${reference}`],
    },
    {
      deadline: DEADLINE,
      grace: PROCESS_GRACE,
    },
  ).pipe(
    Effect.mapError(({ reason }) => {
      return ToolFailed.make(unfinishedReport('gh', reason));
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ToolFailed.make({
      message: `GitHub did not delete the branch ${name}: gh failed with exit code ${exitCode}.`,
      output: stderr,
    });
  }
});
