import { Effect, Schema } from 'effect';

import requiredChecksFile from '#data/required-checks.json' with { type: 'json' };
import { mergeGateReasons } from '#src/features/merge-gate/lib/merge-gate-reasons.ts';
import { decodeRequiredChecks } from '#src/features/merge-gate/model/required-checks.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { CheckRunSchema, decodePullRequest } from '#src/shared/model/github-records.ts';

/**
 * A page of check runs: GitHub wraps the list in `check_runs` and states how many runs the commit has in `total_count`.
 */
const decodeCheckRunsPage = Schema.decodeUnknownEffect(
  Schema.Struct({
    check_runs: Schema.Array(CheckRunSchema),
    total_count: Schema.Int,
  }),
);

/**
 * The reasons the agent may not merge a pull request, none where it may, read from GitHub: the pull request and the
 * check runs of its head commit, all of them, since fewer runs than the commit's `total_count` fail the read.
 */
export const mergeGateOf = Effect.fn('mergeGateOf')(function* (repository: string, pull: number) {
  const gitHub = yield* GitHub;
  const required = yield* decodeRequiredChecks(requiredChecksFile).pipe(Effect.orDie);
  const pullRequest = yield* gitHub.read(`repos/${repository}/pulls/${pull}`, decodePullRequest);

  const runs = yield* gitHub.pages({
    decode: decodeCheckRunsPage,
    itemsOf: (page) => {
      return page.check_runs;
    },
    path: `repos/${repository}/commits/${pullRequest.head.sha}/check-runs`,
    totalOf: (page) => {
      return page.total_count;
    },
  });

  return mergeGateReasons({
    draft: pullRequest.draft,
    required: required.names,
    runs,
    state: pullRequest.state,
  });
});
