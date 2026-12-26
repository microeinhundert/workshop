import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, MutableList, Number, Ref, Schema } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';

import { followRoute } from '#src/shared/lib/follow-route.ts';

/**
 * Follows a route that answers each request with the next of the given answers, for the given time, and says what the
 * follower was told.
 */
const toldBy = Effect.fnUntraced(function* (answers: readonly Response[], time: Duration.Duration) {
  const asked = yield* Ref.make(0);
  const told = MutableList.make<string>();

  const httpClient = HttpClient.make((request) => {
    return Effect.map(Ref.getAndUpdate(asked, Number.increment), (index) => {
      return HttpClientResponse.fromWeb(
        request,
        answers[index] ??
          new Response(null, {
            status: 503,
          }),
      );
    });
  });

  const following = yield* followRoute(Schema.FiniteFromString, 'http://routes.test/live', {
    onLost: () => {
      MutableList.append(told, 'lost');
    },
    onValue: (value) => {
      MutableList.append(told, `value ${value}`);
    },
  }).pipe(Effect.provideService(HttpClient.HttpClient, httpClient), Effect.forkChild);

  yield* TestClock.adjust(time);
  yield* Fiber.interrupt(following);

  return MutableList.toArray(told);
});

describe('Following a live route', () => {
  it.effect('hands on each value and asks again a second after the route ended', () => {
    return Effect.gen(function* () {
      const told = yield* toldBy([new Response('"1"\n"2"\n'), new Response('"3"\n')], Duration.millis(1500));

      assert.deepStrictEqual(told, ['value 1', 'value 2', 'lost', 'value 3', 'lost']);
    });
  });

  it.effect.each([
    {
      answer: () => {
        return new Response('no such route', {
          status: 404,
        });
      },
      name: 'an error',
    },
    {
      answer: () => {
        return new Response('"one"\n');
      },
      name: 'a value of another shape',
    },
  ])('counts $name as lost', ({ answer }) => {
    return Effect.gen(function* () {
      const told = yield* toldBy([answer()], Duration.millis(500));

      assert.deepStrictEqual(told, ['lost']);
    });
  });
});
