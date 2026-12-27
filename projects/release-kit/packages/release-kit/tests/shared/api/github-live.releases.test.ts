import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, releaseBody, releaseOn, REPOSITORY_URL, sentRequest, withGitHub } from '#tests/helpers/scripted-github.ts';
import { sentJson } from '#tests/helpers/scripted-settings.ts';

/**
 * The tag of the release these cases publish and delete.
 */
const TAG = 'widgets@1.3.0';

layer(NodeServices.layer)('GitHub over REST: releases', (it) => {
  it.effect('publishes a draft release with `make_latest` explicit', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, releaseBody(releaseOn(TAG, 7)));
      });

      const release = yield* withGitHub((gitHub) => {
        return gitHub.publishRelease(7, {
          makeLatest: true,
          prerelease: false,
        });
      }).pipe(overScriptedHttp(fetch));

      const request = sentRequest(fetch, 0);
      const body = yield* sentJson(request);

      assert.deepStrictEqual(release, releaseOn(TAG, 7));
      assert.deepStrictEqual([request.method, request.url], ['PATCH', `${REPOSITORY_URL}/releases/7`]);
      assert.deepStrictEqual(body, {
        draft: false,
        make_latest: 'true',
        prerelease: false,
      });
    });
  });

  it.effect('deletes a release by its id', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(null, {
          status: 204,
        });
      });

      yield* withGitHub((gitHub) => {
        return gitHub.deleteRelease(7);
      }).pipe(overScriptedHttp(fetch));

      const request = sentRequest(fetch, 0);

      assert.deepStrictEqual([request.method, request.url], ['DELETE', `${REPOSITORY_URL}/releases/7`]);
    });
  });
});
