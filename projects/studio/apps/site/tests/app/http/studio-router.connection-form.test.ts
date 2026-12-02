import { assert, describe, it } from '@effect/vitest';
import { answerAlways, forgetCalls, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Function } from 'effect';
import { UrlParams } from 'effect/http';

import { SHORT_KEY_MESSAGE } from '#src/features/connections/model/connection-request.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Server-rendered connection form', () => {
  it.effect('answers a server-rendered connection with 502 when the provider fails', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      answerAlways(
        fixture.fetch,
        Function.constant(
          Promise.resolve(
            new Response(null, {
              status: 503,
            }),
          ),
        ),
      );

      const response = yield* fixture.request('/actions/connection', {
        body: UrlParams.fromInput({
          key: 'mock-valid-key',
        }),
      });

      assert.strictEqual(response.status, 502);
    });
  });

  it.effect('rejects a key shorter than the key field allows on the key field, without calling BFL', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      forgetCalls(fixture.fetch);

      const response = yield* fixture.request('/actions/connection', {
        body: UrlParams.fromInput({
          key: 'short',
        }),
      });

      const page = yield* responseText(response);
      assert.strictEqual(response.status, 400);
      assert.include(page, SHORT_KEY_MESSAGE);
      assert.lengthOf(recordedCalls(fixture.fetch), 0);
    });
  });

  it.effect('sends a reload of the rejected key page to the connection page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/actions/connection');

      assert.deepStrictEqual([response.status, response.headers.get('location')], [303, '/connect']);
    });
  });
});
