import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, refusal, REPOSITORY_URL, sentRequest, withGitHub } from '#tests/helpers/scripted-github.ts';
import { sentJson } from '#tests/helpers/scripted-settings.ts';

layer(NodeServices.layer)('GitHub over REST: workflows', (it) => {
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
      const fetch = respondWith(() => {
        return new Response(null, {
          status: 204,
        });
      });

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

  it.effect('fails a refused manual run, naming the permission it needs', () => {
    return Effect.gen(function* () {
      const failure = yield* withGitHub((gitHub) => {
        return gitHub.dispatchWorkflow({
          ref: 'main',
          workflow: '.github/workflows/widgets-release.yml',
        });
      }).pipe(overScriptedHttp(refusal(403, 'Resource not accessible by integration')), Effect.flip);

      assert.include(failure.fix, '`actions: write`');
    });
  });
});
