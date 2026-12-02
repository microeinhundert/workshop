import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Exit, Function, Match, Ref, Schema } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';

import { selectBflBehaviour } from '#src/features/seeding/lib/bfl-behaviour-selection.ts';

/**
 * The origin of the fake stand-in.
 */
const STAND_IN = 'http://127.0.0.1:5300';

/**
 * Reads a request body as JSON.
 */
const decodeBody = Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * One request the fake stand-in received.
 */
interface ReceivedRequest {
  readonly body: unknown;
  readonly method: string;
  readonly url: string;
}

/**
 * A stand-in that answers every request with `status`: `received` reads the method, address and JSON body of each
 * request it received, and `provide` runs an effect against it.
 */
const fakeStandIn = Effect.fnUntraced(function* (status: number) {
  const received = yield* Ref.make<readonly ReceivedRequest[]>([]);

  const client = HttpClient.make(
    Effect.fnUntraced(function* (request) {
      const text = Match.value(request.body).pipe(
        Match.tag('Uint8Array', (body) => {
          return new TextDecoder().decode(body.body);
        }),
        Match.orElse(Function.constant('null')),
      );

      const body = yield* Effect.orDie(decodeBody(text));

      yield* Ref.update(
        received,
        Array.append({
          body,
          method: request.method,
          url: request.url,
        }),
      );

      return HttpClientResponse.fromWeb(
        request,
        new Response(null, {
          status,
        }),
      );
    }),
  );

  return {
    provide: Effect.provideService(HttpClient.HttpClient, client),
    received: Ref.get(received),
  };
});

describe('BFL behaviour selection', () => {
  it.effect("puts the behaviour to the stand-in's control route", () => {
    return Effect.gen(function* () {
      const standIn = yield* fakeStandIn(204);

      yield* selectBflBehaviour(STAND_IN)('failed').pipe(standIn.provide);

      const received = yield* standIn.received;

      assert.deepStrictEqual(received, [
        {
          body: {
            behaviour: 'failed',
          },
          method: 'PUT',
          url: `${STAND_IN}/control/bfl-behaviour`,
        },
      ]);
    });
  });

  it.effect('dies when the stand-in refuses', () => {
    return Effect.gen(function* () {
      const standIn = yield* fakeStandIn(500);

      const exit = yield* selectBflBehaviour(STAND_IN)('pending').pipe(standIn.provide, Effect.exit);

      assert.isTrue(Exit.hasDies(exit));
    });
  });
});
