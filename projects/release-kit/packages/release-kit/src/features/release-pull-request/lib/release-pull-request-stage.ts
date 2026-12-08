import { Array, Effect, Option } from 'effect';

import { versionReleasePullRequest } from '#src/features/release-pull-request/lib/release-pull-request-version.ts';
import type { ReleasePullRequest } from '#src/features/release-pull-request/model/release-pull-request.ts';
import { Git } from '#src/shared/api/git.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * Updates the open pull request from the release branch to the given title and body, or opens one into the default
 * branch where none is open: the pull request either way.
 */
const openOrUpdate = Effect.fnUntraced(function* (pullRequest: ReleasePullRequest) {
  const gitHub = yield* GitHub;
  const open = yield* gitHub.openPullRequests(pullRequest.branch);

  const text = {
    body: pullRequest.body,
    title: pullRequest.title,
  };

  return yield* Option.match(Array.head(open), {
    onNone: () => {
      return Effect.flatMap(gitHub.defaultBranch, (base) => {
        return gitHub.createPullRequest({
          ...text,
          base,
          head: pullRequest.branch,
        });
      });
    },
    onSome: (current) => {
      return gitHub.updatePullRequest(current.number, text);
    },
  });
});

/**
 * Pushes the versioned working tree as the release branch, rewritten from the commit checked out, and opens or updates
 * its pull request; the job's `pull-request` output is its number.
 */
const publishPullRequest = Effect.fnUntraced(function* (pullRequest: ReleasePullRequest) {
  const git = yield* Git;
  const runner = yield* Runner;

  yield* git.pushBranch(pullRequest.branch, pullRequest.title);
  const opened = yield* openOrUpdate(pullRequest);

  yield* runner.output('pull-request', `${opened.number}`);
  yield* runner.summary(`Release pull request #${opened.number} on \`${pullRequest.branch}\`: ${pullRequest.title}\n`);
});

/**
 * The `release-pr` stage of the Project whose configuration `--config` names: versions the working tree with the
 * Project's pending changesets, pushes it as `changeset-release/<name>` and opens the release pull request, or updates
 * the one open from that branch. Every write repeats safely, so a rerun after a cut-off ends where an uncut run ends. A
 * Project with no changeset naming a package writes nothing and says so in the job summary.
 */
export const releasePullRequestStage = Effect.fn('releasePullRequestStage')(function* (configFlag: string) {
  const versioned = yield* versionReleasePullRequest(configFlag);

  if (Option.isNone(versioned)) {
    const runner = yield* Runner;

    return yield* runner.summary('No release pull request: no pending changeset names a package of the Project.\n');
  }

  return yield* publishPullRequest(versioned.value);
});
