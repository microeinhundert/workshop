import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Effect } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, sentRequest, withGitHub } from '#tests/helpers/scripted-github.ts';
import { sentJson } from '#tests/helpers/scripted-settings.ts';

layer(NodeServices.layer)('GitHub over REST: an environment’s protection rules', (it) => {
  it.effect('sends an environment’s reviewers without a wait timer it lacks, and its wait timer without reviewers it lacks', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, {
          name: 'widgets/prod',
        });
      });

      yield* withGitHub((gitHub) => {
        return Effect.andThen(
          gitHub.putEnvironment('widgets/prod', {
            preventSelfReview: false,
            refMode: 'any',
            reviewers: [
              {
                id: 41,
                type: 'User',
              },
            ],
            waitTimer: 0,
          }),
          gitHub.putEnvironment('widgets/prod', {
            preventSelfReview: false,
            refMode: 'any',
            reviewers: [],
            waitTimer: 15,
          }),
        );
      }).pipe(overScriptedHttp(fetch));

      const reviewedBody = yield* sentJson(sentRequest(fetch, 0));
      const timedBody = yield* sentJson(sentRequest(fetch, 1));

      assert.deepStrictEqual(reviewedBody, {
        deployment_branch_policy: null,
        prevent_self_review: false,
        reviewers: [
          {
            id: 41,
            type: 'User',
          },
        ],
      });
      assert.deepStrictEqual(timedBody, {
        deployment_branch_policy: null,
        wait_timer: 15,
      });
    });
  });
});
