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
 * Why a release pull request is closed, as its body and the summary say it.
 */
const NOTHING_PENDING = 'no pending changeset names a package of the Project.';

/**
 * Closes each pull request still open from the release branch once nothing is pending, so that none offers versions no
 * run will release: its body says why above the release notes it kept, and the job summary names it; with none open,
 * the summary says there is no release pull request.
 */
const closeStale = Effect.fnUntraced(function* (branch: string) {
  const gitHub = yield* GitHub;
  const runner = yield* Runner;
  const open = yield* gitHub.openPullRequests(branch);

  if (!Array.isReadonlyArrayNonEmpty(open)) {
    return yield* runner.summary(`No release pull request: ${NOTHING_PENDING}\n`);
  }

  yield* Effect.forEach(
    open,
    Effect.fnUntraced(function* (stale) {
      yield* gitHub.closePullRequest(stale.number, `Closed by release-kit: ${NOTHING_PENDING} The versions below are no longer pending, so nothing is left for this pull request to release.\n\n---\n\n${stale.body}`);
      yield* runner.summary(`Closed release pull request #${stale.number} on \`${branch}\`: ${NOTHING_PENDING}\n`);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The `release-pr` stage of the Project whose configuration `--config` names: versions the working tree with the
 * Project's pending changesets, pushes it as `changeset-release/<name>` and opens the release pull request, or updates
 * the one open from that branch. Every write repeats safely, so a rerun after a cut-off ends where an uncut run ends. A
 * Project with no changeset naming a package versions nothing and closes the release pull request still open
 * ({@link closeStale}).
 */
export const releasePullRequestStage = Effect.fn('releasePullRequestStage')(function* (configFlag: string) {
  const { branch, pullRequest } = yield* versionReleasePullRequest(configFlag);

  if (Option.isNone(pullRequest)) {
    return yield* closeStale(branch);
  }

  return yield* publishPullRequest(pullRequest.value);
});
