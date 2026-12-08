import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Effect, pipe, String } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, REPOSITORY_URL, sentRequest, withGitHub } from '#tests/helpers/scripted-github.ts';
import { PROD_URL, sentAddresses, sentJson } from '#tests/helpers/scripted-settings.ts';

layer(NodeServices.layer)('GitHub over REST: environments', (it) => {
  it.effect('lists the environments with their reviewers, their ref mode and the refs of those with custom policies', () => {
    return Effect.gen(function* () {
      const fetch = respondWith((url) => {
        if (pipe(url, String.includes('/deployment-branch-policies'))) {
          return jsonResponse(200, {
            branch_policies: [
              {
                id: 4,
                name: 'main',
                type: 'branch',
              },
              {
                id: 5,
                name: 'widgets@*',
                type: 'tag',
              },
            ],
            total_count: 2,
          });
        }

        return jsonResponse(200, {
          environments: [
            {
              deployment_branch_policy: {
                custom_branch_policies: true,
                protected_branches: false,
              },
              name: 'widgets/prod',
              protection_rules: [
                {
                  prevent_self_review: true,
                  reviewers: [
                    {
                      reviewer: {
                        id: 41,
                      },
                      type: 'User',
                    },
                  ],
                  type: 'required_reviewers',
                },
                {
                  type: 'wait_timer',
                  wait_timer: 30,
                },
              ],
            },
            {
              deployment_branch_policy: null,
              name: 'widgets/pr-3',
              protection_rules: [],
            },
            {
              deployment_branch_policy: {
                custom_branch_policies: false,
                protected_branches: true,
              },
              name: 'github-pages',
            },
          ],
          total_count: 3,
        });
      });

      const environments = yield* withGitHub((gitHub) => {
        return gitHub.environments;
      }).pipe(overScriptedHttp(fetch));

      assert.deepStrictEqual(environments, [
        {
          name: 'widgets/prod',
          preventSelfReview: true,
          refMode: 'custom',
          refs: [
            {
              id: 4,
              name: 'main',
              type: 'branch',
            },
            {
              id: 5,
              name: 'widgets@*',
              type: 'tag',
            },
          ],
          reviewers: [
            {
              id: 41,
              type: 'User',
            },
          ],
          waitTimer: 30,
        },
        {
          name: 'widgets/pr-3',
          preventSelfReview: false,
          refMode: 'any',
          refs: [],
          reviewers: [],
          waitTimer: 0,
        },
        {
          name: 'github-pages',
          preventSelfReview: false,
          refMode: 'protected',
          refs: [],
          reviewers: [],
          waitTimer: 0,
        },
      ]);
      assert.deepStrictEqual(sentAddresses(fetch), [`GET ${REPOSITORY_URL}/environments`, `GET ${PROD_URL}/deployment-branch-policies`]);
    });
  });

  it.effect('sets an environment’s reviewers and custom refs, or lets it accept any ref, sending back its wait timer and self-review rule', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, {
          name: 'widgets/prod',
        });
      });

      yield* withGitHub((gitHub) => {
        return Effect.andThen(
          gitHub.putEnvironment('widgets/prod', {
            preventSelfReview: true,
            refMode: 'custom',
            reviewers: [
              {
                id: 41,
                type: 'User',
              },
            ],
            waitTimer: 30,
          }),
          gitHub.putEnvironment('widgets/prod', {
            preventSelfReview: false,
            refMode: 'any',
            reviewers: [],
            waitTimer: 0,
          }),
        );
      }).pipe(overScriptedHttp(fetch));

      const custom = sentRequest(fetch, 0);
      const any = sentRequest(fetch, 1);

      const customBody = yield* sentJson(custom);
      const anyBody = yield* sentJson(any);

      assert.deepStrictEqual([custom.method, custom.url], ['PUT', PROD_URL]);
      assert.deepStrictEqual(customBody, {
        deployment_branch_policy: {
          custom_branch_policies: true,
          protected_branches: false,
        },
        prevent_self_review: true,
        reviewers: [
          {
            id: 41,
            type: 'User',
          },
        ],
        wait_timer: 30,
      });
      assert.deepStrictEqual(anyBody, {
        deployment_branch_policy: null,
        prevent_self_review: false,
        reviewers: [],
        wait_timer: 0,
      });
    });
  });

  it.effect('adds and removes an environment’s ref policies, and deletes an environment', () => {
    return Effect.gen(function* () {
      const fetch = respondWith((url) => {
        if (pipe(url, String.endsWith('/deployment-branch-policies'))) {
          return jsonResponse(200, {
            id: 6,
            name: 'widgets@*',
            type: 'tag',
          });
        }

        return new Response(null, {
          status: 204,
        });
      });

      yield* withGitHub((gitHub) => {
        return Effect.all(
          [
            gitHub.addRefPolicy('widgets/prod', {
              name: 'widgets@*',
              type: 'tag',
            }),
            gitHub.removeRefPolicy('widgets/prod', 4),
            gitHub.deleteEnvironment('widgets/pr-3'),
          ],
          {
            concurrency: 1,
          },
        );
      }).pipe(overScriptedHttp(fetch));

      const added = yield* sentJson(sentRequest(fetch, 0));

      assert.deepStrictEqual(sentAddresses(fetch), [`POST ${PROD_URL}/deployment-branch-policies`, `DELETE ${PROD_URL}/deployment-branch-policies/4`, `DELETE ${REPOSITORY_URL}/environments/widgets%2Fpr-3`]);
      assert.deepStrictEqual(added, {
        name: 'widgets@*',
        type: 'tag',
      });
    });
  });
});
