import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, pipe, String } from 'effect';

import { withRetriesElapsed } from '#tests/helpers/elapsed-retries.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, refusal, releaseBody, releaseOn, REPOSITORY_URL, sentRequest, sentRequests, withGitHub } from '#tests/helpers/scripted-github.ts';

/**
 * The tag release-kit reads and writes in these cases.
 */
const TAG = 'widgets@1.3.0';

/**
 * The commit the tag points at.
 */
const COMMIT = 'c0ffee0000000000000000000000000000000001';

layer(NodeServices.layer)('GitHub over REST: reads and retries', (it) => {
  it.effect('reads a tag by its name, with the token as a bearer and the API version', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, {
          object: {
            sha: COMMIT,
            type: 'commit',
          },
        });
      });

      const tag = yield* withGitHub((gitHub) => {
        return gitHub.tag(TAG);
      }).pipe(overScriptedHttp(fetch));

      const request = sentRequest(fetch, 0);

      assertSome(tag, {
        commit: COMMIT,
        name: TAG,
      });
      assert.strictEqual(request.url, `${REPOSITORY_URL}/git/ref/tags/widgets%401.3.0`);
      assert.strictEqual(request.headers.get('authorization'), 'Bearer ghs_scripted');
      assert.strictEqual(request.headers.get('x-github-api-version'), '2022-11-28');
    });
  });

  it.effect('reads the commit an annotated tag points at through its tag object', () => {
    return Effect.gen(function* () {
      const fetch = respondWith((url) => {
        if (pipe(url, String.endsWith('/git/tags/7a90000000000000000000000000000000000001'))) {
          return jsonResponse(200, {
            object: {
              sha: COMMIT,
              type: 'commit',
            },
          });
        }

        return jsonResponse(200, {
          object: {
            sha: '7a90000000000000000000000000000000000001',
            type: 'tag',
          },
        });
      });

      const tag = yield* withGitHub((gitHub) => {
        return gitHub.tag(TAG);
      }).pipe(overScriptedHttp(fetch));

      assertSome(tag, {
        commit: COMMIT,
        name: TAG,
      });
    });
  });

  it.effect('lists the releases page by page and keeps those on the tag, drafts included', () => {
    return Effect.gen(function* () {
      const releases = Array.makeBy(150, (index) => {
        return releaseOn(index === 120 ? TAG : `other@${index}`, index);
      });

      const fetch = respondWith((url) => {
        if (pipe(url, String.includes('page=2'))) {
          return jsonResponse(200, Array.map(Array.drop(releases, 100), releaseBody));
        }

        return jsonResponse(200, Array.map(Array.take(releases, 100), releaseBody));
      });

      const found = yield* withGitHub((gitHub) => {
        return gitHub.releases(TAG);
      }).pipe(overScriptedHttp(fetch));

      assert.deepStrictEqual(found, [releaseOn(TAG, 120)]);
      assert.strictEqual(sentRequests(fetch).length, 2);
    });
  });

  it.effect('retries a GitHub that answers 502, then reads on', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, {
          default_branch: 'main',
        });
      });

      answerNext(fetch, () => {
        return Promise.resolve(
          jsonResponse(502, {
            message: 'Server Error',
          }),
        );
      });

      const branch = yield* withRetriesElapsed(
        withGitHub((gitHub) => {
          return gitHub.defaultBranch;
        }).pipe(overScriptedHttp(fetch)),
      );

      assert.strictEqual(branch, 'main');
      assert.strictEqual(sentRequests(fetch).length, 2);
    });
  });

  it.effect('gives a GitHub that keeps answering 503 up after five tries, naming the rerun', () => {
    return Effect.gen(function* () {
      const fetch = refusal(503, 'Service Unavailable');

      const failure = yield* withRetriesElapsed(
        withGitHub((gitHub) => {
          return gitHub.defaultBranch;
        }).pipe(overScriptedHttp(fetch), Effect.flip),
      );

      assert.strictEqual(failure._tag, 'GitHubRequestFailed');
      assert.include(failure.message, 'after 5 tries');
      assert.include(failure.fix, 'Rerun the job');
      assert.strictEqual(sentRequests(fetch).length, 5);
    });
  });

  it.effect('retries a spent rate limit as transient', () => {
    return Effect.gen(function* () {
      const fetch = refusal(403, 'API rate limit exceeded', {
        'x-ratelimit-remaining': '0',
      });

      yield* withRetriesElapsed(
        withGitHub((gitHub) => {
          return gitHub.defaultBranch;
        }).pipe(overScriptedHttp(fetch), Effect.flip),
      );

      assert.strictEqual(sentRequests(fetch).length, 5);
    });
  });

  it.effect('fails naming `GITHUB_REPOSITORY` where the job does not set it', () => {
    return Effect.gen(function* () {
      const fetch = refusal(500, 'never asked');

      const failure = yield* withGitHub((gitHub) => {
        return gitHub.defaultBranch;
      }).pipe(overScriptedHttp(fetch, {}), Effect.flip);

      assert.include(failure.message, 'GITHUB_REPOSITORY');
      assert.deepStrictEqual(sentRequests(fetch), []);
    });
  });
});
