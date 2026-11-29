import { assert, describe, it } from '@effect/vitest';
import { answerAlways } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Function } from 'effect';
import { UrlParams } from 'effect/http';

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

  it.effect('shows why a key was rejected in the server-rendered form status', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.request('/actions/connection', {
        body: UrlParams.fromInput({
          key: 'short',
        }),
      });

      const page = yield* responseText(response);
      assert.match(page, /id="status"[^>]*[\s\S]*API key/u);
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
