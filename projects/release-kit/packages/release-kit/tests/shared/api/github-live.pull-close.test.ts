import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Effect } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, REPOSITORY_URL, sentRequest, withGitHub } from '#tests/helpers/scripted-github.ts';
import { sentJson } from '#tests/helpers/scripted-settings.ts';

/**
 * The closed release pull request as the REST API answers it.
 */
const CLOSED_BODY = {
  base: {
    ref: 'main',
  },
  body: 'Nothing is left to release.',
  head: {
    ref: 'changeset-release/widgets',
  },
  number: 12,
  state: 'closed',
  title: 'Release widgets',
};

layer(NodeServices.layer)('GitHub over REST: closing a pull request', (it) => {
  it.effect('closes a pull request by its number with one PATCH that sets its body and state', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, CLOSED_BODY);
      });

      const closed = yield* withGitHub((gitHub) => {
        return gitHub.closePullRequest(12, 'Nothing is left to release.');
      }).pipe(overScriptedHttp(fetch));

      const sent = yield* sentJson(sentRequest(fetch, 0));

      assert.deepStrictEqual([sentRequest(fetch, 0).method, sentRequest(fetch, 0).url], ['PATCH', `${REPOSITORY_URL}/pulls/12`]);
      assert.deepStrictEqual(sent, {
        body: 'Nothing is left to release.',
        state: 'closed',
      });
      assert.deepStrictEqual(closed, {
        base: 'main',
        body: 'Nothing is left to release.',
        head: 'changeset-release/widgets',
        number: 12,
        title: 'Release widgets',
      });
    });
  });
});
