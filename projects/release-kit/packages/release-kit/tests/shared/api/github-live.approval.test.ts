import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Effect, type Schema } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, refusal, releaseBody, releaseOn, REPOSITORY_URL, sentRequest, withGitHub } from '#tests/helpers/scripted-github.ts';

/**
 * The tag of the release these cases approve.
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

/**
 * The body a request was sent with, read as JSON.
 */
const sentJson = (request: Request) => {
  return Effect.promise((): Promise<Schema.Json> => {
    return request.json();
  });
};

/**
 * A GitHub that answers every request with no content.
 */
const noContent = () => {
  return respondWith(() => {
    return new Response(null, {
      status: 204,
    });
  });
};

layer(NodeServices.layer)('GitHub over REST: approval', (it) => {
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
      const fetch = noContent();

      yield* withGitHub((gitHub) => {
        return gitHub.deleteRelease(7);
      }).pipe(overScriptedHttp(fetch));

      const request = sentRequest(fetch, 0);

      assert.deepStrictEqual([request.method, request.url], ['DELETE', `${REPOSITORY_URL}/releases/7`]);
    });
  });

  it.effect('reads the workflow file a run ran', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, {
          id: 4242,
          path: '.github/workflows/widgets-release.yml',
        });
      });

      const workflow = yield* withGitHub((gitHub) => {
        return gitHub.runWorkflow('4242');
      }).pipe(overScriptedHttp(fetch));

      assert.strictEqual(workflow, '.github/workflows/widgets-release.yml');
      assert.strictEqual(sentRequest(fetch, 0).url, `${REPOSITORY_URL}/actions/runs/4242`);
    });
  });

  it.effect('starts a manual run of a workflow by its file name', () => {
    return Effect.gen(function* () {
      const fetch = noContent();

      yield* withGitHub((gitHub) => {
        return gitHub.dispatchWorkflow({
          ref: 'main',
          workflow: '.github/workflows/widgets-release.yml',
        });
      }).pipe(overScriptedHttp(fetch));

      const request = sentRequest(fetch, 0);
      const body = yield* sentJson(request);

      assert.deepStrictEqual([request.method, request.url], ['POST', `${REPOSITORY_URL}/actions/workflows/widgets-release.yml/dispatches`]);
      assert.deepStrictEqual(body, {
        ref: 'main',
      });
    });
  });

  it.effect('fails a refused Deployment or manual run, naming the permission each needs', () => {
    return Effect.gen(function* () {
      const refused = refusal(403, 'Resource not accessible by integration');

      const deployment = yield* withGitHub((gitHub) => {
        return gitHub.createDeployment({
          environment: 'widgets/stable',
          payload: PAYLOAD,
          ref: TAG,
        });
      }).pipe(overScriptedHttp(refused), Effect.flip);

      const dispatch = yield* withGitHub((gitHub) => {
        return gitHub.dispatchWorkflow({
          ref: 'main',
          workflow: '.github/workflows/widgets-release.yml',
        });
      }).pipe(overScriptedHttp(refused), Effect.flip);

      assert.include(deployment.fix, '`deployments: write`');
      assert.include(dispatch.fix, '`actions: write`');
    });
  });
});
