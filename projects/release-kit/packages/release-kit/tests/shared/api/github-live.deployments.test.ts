import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, refusal, REPOSITORY_URL, sentRequest, withGitHub } from '#tests/helpers/scripted-github.ts';
import { sentJson } from '#tests/helpers/scripted-settings.ts';

/**
 * The tag of the release these cases deploy.
 */
const TAG = 'widgets@1.3.0';

/**
 * The payload release-kit gives the Deployment of that release.
 */
const PAYLOAD = {
  handle: '@acme/widgets@1.3.0',
  run: '4242',
  target: '@acme/widgets',
  version: '1.3.0',
};

layer(NodeServices.layer)('GitHub over REST: Deployments', (it) => {
  it.effect('creates a Deployment that merges nothing and waits for no checks', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(201, {
          environment: 'widgets/stable',
          id: 31,
          payload: PAYLOAD,
          ref: TAG,
        });
      });

      const deployment = yield* withGitHub((gitHub) => {
        return gitHub.createDeployment({
          environment: 'widgets/stable',
          payload: PAYLOAD,
          ref: TAG,
        });
      }).pipe(overScriptedHttp(fetch));

      const request = sentRequest(fetch, 0);
      const body = yield* sentJson(request);

      assert.deepStrictEqual(deployment, {
        environment: 'widgets/stable',
        id: 31,
        payload: PAYLOAD,
        ref: TAG,
        statuses: [],
      });
      assert.deepStrictEqual([request.method, request.url], ['POST', `${REPOSITORY_URL}/deployments`]);
      assert.deepStrictEqual(body, {
        auto_merge: false,
        environment: 'widgets/stable',
        payload: PAYLOAD,
        ref: TAG,
        required_contexts: [],
        transient_environment: false,
      });
    });
  });

  it.effect('adds a status to a Deployment, leaving GitHub to retire the earlier ones', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(201, {
          description: 'Approved',
          state: 'success',
        });
      });

      yield* withGitHub((gitHub) => {
        return gitHub.createDeploymentStatus(31, {
          description: 'Approved',
          state: 'success',
        });
      }).pipe(overScriptedHttp(fetch));

      const request = sentRequest(fetch, 0);
      const body = yield* sentJson(request);

      assert.strictEqual(request.url, `${REPOSITORY_URL}/deployments/31/statuses`);
      assert.deepStrictEqual(body, {
        auto_inactive: true,
        description: 'Approved',
        state: 'success',
      });
    });
  });

  it.effect('fails a refused Deployment, naming the permission it needs', () => {
    return Effect.gen(function* () {
      const failure = yield* withGitHub((gitHub) => {
        return gitHub.createDeployment({
          environment: 'widgets/stable',
          payload: PAYLOAD,
          ref: TAG,
        });
      }).pipe(overScriptedHttp(refusal(403, 'Resource not accessible by integration')), Effect.flip);

      assert.include(failure.fix, '`deployments: write`');
    });
  });
});
