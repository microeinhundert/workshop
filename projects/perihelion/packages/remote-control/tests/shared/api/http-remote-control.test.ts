import { assert, describe, it } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { bodyText, firstRequest, neverAnswering, scriptedFetch, stubClient } from '@microeinhundert/test-kit';
import { Context, Effect, Fiber, Layer, Option, Schema, String } from 'effect';
import { HttpClient } from 'effect/http';
import { TestClock } from 'effect/testing';

import { httpRemoteControlLayer } from '#src/shared/api/http-remote-control.ts';
import { RemoteAnswerUnreadable, RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';
import { RemoteControl } from '#src/shared/model/remote-control.ts';
import { REMOTE_ANSWER_DEADLINE, STAGE_ENDPOINT } from '#src/shared/model/remote-endpoint.ts';
import { unexpectedAt } from '#tests/helpers/schema-issues.ts';

/**
 * The connection over HTTP, sending through the given `fetch` stub.
 */
const connectionThrough = Effect.fnUntraced(function* (fetch: typeof globalThis.fetch) {
  const client = yield* stubClient(fetch);
  const services = yield* httpRemoteControlLayer(STAGE_ENDPOINT).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client)), Layer.build);

  return Context.get(services, RemoteControl);
});

/**
 * Reads the JSON text of a request's body.
 */
const decodeJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * A call of the stage actor's `Cue`, as the stage's client sends it.
 */
const CUE_CALL = {
  FunctionName: 'Cue',
  ObjectPath: '/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage',
};

describe('Remote Control over HTTP', () => {
  it.effect('puts a body to the route on the stage’s HTTP port and gives the status and JSON it answered', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.resolve(
          Response.json({
            ReturnValue: true,
          }),
        );
      });

      const remoteControl = yield* connectionThrough(fetch.run);

      const response = yield* remoteControl.send({
        body: Option.some(CUE_CALL),
        route: '/remote/object/call',
        verb: 'PUT',
      });

      const request = firstRequest(fetch);

      assert.strictEqual(request.url, 'http://127.0.0.1:30010/remote/object/call');
      assert.strictEqual(request.init?.method, 'PUT');
      const sent = yield* decodeJson(globalThis.String(bodyText(request.init?.body)));

      assert.deepStrictEqual(sent, CUE_CALL);
      assert.strictEqual(response.status, 200);
      assertSome(response.body, {
        ReturnValue: true,
      });
    });
  });

  it.effect('gives a refusal’s status and body as an answer, and an empty body as none', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.resolve(
          new Response('', {
            status: 404,
          }),
        );
      });

      const remoteControl = yield* connectionThrough(fetch.run);

      const response = yield* remoteControl.send({
        body: Option.none(),
        route: '/remote/info',
        verb: 'GET',
      });

      assert.strictEqual(firstRequest(fetch).init?.method, 'GET');
      assert.deepStrictEqual(response, {
        body: Option.none(),
        status: 404,
      });
    });
  });

  it.effect('fails with RemoteAnswerUnreadable where the body is no JSON', () => {
    return Effect.gen(function* () {
      const remoteControl = yield* connectionThrough(
        scriptedFetch(() => {
          return Promise.resolve(new Response('<html>'));
        }).run,
      );

      const failure = yield* Effect.flip(
        remoteControl.send({
          body: Option.none(),
          route: '/remote/info',
          verb: 'GET',
        }),
      );

      deepStrictEqual(
        failure,
        RemoteAnswerUnreadable.make({
          // Effect's JSON parser states what it expected (SchemaGetter.parseJson); the test holds the issue's kind and
          // place.
          message: String.concat('Remote Control answered with a body that is no JSON: ', unexpectedAt([], 'a valid JSON string')),
        }),
      );
    });
  });

  it.effect('fails with RemoteControlUnreachable, naming the address, where nothing listens', () => {
    return Effect.gen(function* () {
      const remoteControl = yield* connectionThrough(
        scriptedFetch(() => {
          return Promise.reject(new TypeError('fetch failed'));
        }).run,
      );

      const failure = yield* Effect.flip(
        remoteControl.send({
          body: Option.none(),
          route: '/remote/info',
          verb: 'GET',
        }),
      );

      deepStrictEqual(
        failure,
        RemoteControlUnreachable.make({
          message: 'Remote Control at 127.0.0.1:30010 could not be reached: TransportError. Is the stage running (npm run unreal:game)?',
        }),
      );
    });
  });

  it.effect('fails with RemoteControlUnreachable where no answer comes within the deadline', () => {
    return Effect.gen(function* () {
      const remoteControl = yield* connectionThrough(neverAnswering().run);

      const fiber = yield* remoteControl
        .send({
          body: Option.none(),
          route: '/remote/info',
          verb: 'GET',
        })
        .pipe(Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(REMOTE_ANSWER_DEADLINE);

      const failure = yield* Fiber.join(fiber);

      deepStrictEqual(
        failure,
        RemoteControlUnreachable.make({
          message: 'Remote Control at 127.0.0.1:30010 gave no answer within 10s. Is the stage running (npm run unreal:game)?',
        }),
      );
    });
  });
});
