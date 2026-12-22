import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { firstRequest, inRealTime, scriptedFetch, stubClient } from '@microeinhundert/test-kit';
import { Array, Context, Effect, Layer, Option, Ref } from 'effect';
import { FetchHttpClient, HttpClient, HttpServerResponse } from 'effect/http';

import { httpRemoteControlLayer } from '#src/shared/api/http-remote-control.ts';
import { RemoteCallRefused } from '#src/shared/model/remote-control-failures.ts';
import { RemoteControl } from '#src/shared/model/remote-control.ts';
import { STAGE_ENDPOINT } from '#src/shared/model/remote-endpoint.ts';
import { servedOnLoopback } from '#tests/helpers/loopback-server.ts';

describe('Remote Control over HTTP, redirected', () => {
  it.effect('follows no redirect, failing with RemoteCallRefused that names it, so the command reaches no other host', () => {
    return Effect.gen(function* () {
      const reached = yield* Ref.make<readonly string[]>([]);

      const elsewhere = yield* servedOnLoopback((request) => {
        return Ref.update(reached, Array.append(request.url)).pipe(Effect.as(HttpServerResponse.empty()));
      });

      const redirecting = yield* servedOnLoopback((request) => {
        return Effect.succeed(
          HttpServerResponse.redirect(`http://127.0.0.1:${elsewhere}${request.url}`, {
            status: 307,
          }),
        );
      });

      const services = yield* httpRemoteControlLayer({
        host: '127.0.0.1',
        httpPort: redirecting,
        webSocketPort: 1,
      }).pipe(Layer.provide(FetchHttpClient.layer), Layer.build);

      const result = yield* Context.get(services, RemoteControl)
        .send({
          body: Option.some({
            functionName: 'NextAct',
          }),
          route: '/remote/object/call',
          verb: 'PUT',
        })
        .pipe(inRealTime('The request over loopback'), Effect.result);

      assertFailure(
        result,
        RemoteCallRefused.make({
          message: `Remote Control answered PUT http://127.0.0.1:${redirecting}/remote/object/call with a redirect (307 to http://127.0.0.1:${elsewhere}/remote/object/call), which the client never follows.`,
          status: 307,
        }),
      );
      const reachedUrls = yield* Ref.get(reached);

      assert.deepStrictEqual(reachedUrls, []);
    });
  });

  it.effect('tells fetch not to follow a redirect, though the context’s own options say to, and keeps every other of them', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.resolve(Response.json({}));
      });

      const client = yield* stubClient(fetch.run);
      const services = yield* httpRemoteControlLayer(STAGE_ENDPOINT).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client)), Layer.build);

      yield* Context.get(services, RemoteControl)
        .send({
          body: Option.none(),
          route: '/remote/info',
          verb: 'GET',
        })
        .pipe(
          Effect.provideService(
            FetchHttpClient.RequestInit,
            FetchHttpClient.RequestInit.of({
              cache: 'no-store',
              credentials: 'include',
              redirect: 'follow',
            }),
          ),
        );

      const { init } = firstRequest(fetch);

      assert.deepStrictEqual([init?.cache, init?.credentials, init?.redirect], ['no-store', 'include', 'manual']);
    });
  });

  it.effect('takes an answer of status 0, which a browser gives a redirect it hands back unread, as a redirect', () => {
    return Effect.gen(function* () {
      // Node builds no opaque redirect; an error response is the one answer of status 0 it can give.
      const client = yield* stubClient(
        scriptedFetch(() => {
          return Promise.resolve(Response.error());
        }).run,
      );

      const services = yield* httpRemoteControlLayer(STAGE_ENDPOINT).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client)), Layer.build);

      const result = yield* Context.get(services, RemoteControl)
        .send({
          body: Option.none(),
          route: '/remote/info',
          verb: 'GET',
        })
        .pipe(Effect.result);

      assertFailure(
        result,
        RemoteCallRefused.make({
          message: 'Remote Control answered GET http://127.0.0.1:30010/remote/info with a redirect (0), which the client never follows.',
          status: 0,
        }),
      );
    });
  });
});
