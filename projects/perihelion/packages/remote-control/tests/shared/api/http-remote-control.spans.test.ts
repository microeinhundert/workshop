import { assert, describe, it } from '@effect/vitest';
import { firstRequest, scriptedFetch, stubClient } from '@microeinhundert/test-kit';
import { Context, Effect, Layer, Option } from 'effect';
import { HttpClient } from 'effect/http';

import { httpRemoteControlLayer } from '#src/shared/api/http-remote-control.ts';
import { RemoteControl, type RemoteRequest } from '#src/shared/model/remote-control.ts';
import { STAGE_ENDPOINT } from '#src/shared/model/remote-endpoint.ts';
import { recordedSpans } from '#tests/helpers/recorded-spans.ts';

/**
 * The request for the routes Remote Control serves.
 */
const INFO_REQUEST: RemoteRequest = {
  body: Option.none(),
  route: '/remote/info',
  verb: 'GET',
};

describe('Spans of the connection over HTTP', () => {
  it.effect('makes one span of a request, and sends the stage no header of the trace', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.resolve(Response.json({}));
      });

      const client = yield* stubClient(fetch.run);
      const services = yield* httpRemoteControlLayer(STAGE_ENDPOINT).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client)), Layer.build);

      const { spans } = yield* recordedSpans(Context.get(services, RemoteControl).send(INFO_REQUEST));

      const headers = new Headers(firstRequest(fetch).init?.headers);

      assert.deepStrictEqual(spans, [
        {
          attributes: {
            'sentry.op': 'http.client',
            'stage.connection': 'http',
            'stage.outcome': 'Success',
          },
          name: 'HttpRemoteControl.send',
        },
      ]);
      assert.isFalse(headers.has('traceparent'));
      assert.isFalse(headers.has('b3'));
    });
  });
});
