import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Formatter, Function, MutableList, Number, Option, Ref, Schema } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { TestClock, TestConsole } from 'effect/testing';

import { followRoute } from '#src/shared/lib/follow-route.ts';

/**
 * A route that sends the given lines and ends.
 */
const sends = (lines: string) => {
  return Effect.sync(() => {
    return new Response(lines);
  });
};

/**
 * A route that refuses the request.
 */
const refuses = (status: number) => {
  return Effect.sync(() => {
    return new Response(null, {
      status,
    });
  });
};

/**
 * Follows a route that answers each request with the next of the given answers, for the given time, and says what the
 * follower was told and what it logged. The page may do more with a loss.
 */
const followed = Effect.fnUntraced(function* (answers: readonly Effect.Effect<Response>[], time: Duration.Duration, afterLoss: () => void = Function.constVoid) {
  const asked = yield* Ref.make(0);
  const told = MutableList.make<string>();

  const httpClient = HttpClient.make(
    Effect.fnUntraced(function* (request) {
      const index = yield* Ref.getAndUpdate(asked, Number.increment);
      const answer = yield* answers[index] ?? refuses(503);

      return HttpClientResponse.fromWeb(request, answer);
    }),
  );

  const following = yield* followRoute(Schema.FiniteFromString, 'http://routes.test/live', {
    onLost: () => {
      MutableList.append(told, 'lost');
      afterLoss();
    },
    onValue: (value) => {
      MutableList.append(told, `value ${value}`);
    },
  }).pipe(Effect.provideService(HttpClient.HttpClient, httpClient), Effect.forkChild);

  yield* TestClock.adjust(time);
  yield* Fiber.interrupt(following);
  const logged = yield* TestConsole.logLines;

  return {
    logged: Array.join(
      Array.map(logged, (line) => {
        return Formatter.format(line);
      }),
      '\n',
    ),
    told: MutableList.toArray(told),
  };
});

describe('Following a live route', () => {
  it.effect('hands on each value and asks again a second after the route ended', () => {
    return Effect.gen(function* () {
      const { told } = yield* followed([sends('"1"\n"2"\n'), sends('"3"\n')], Duration.millis(1500));

      assert.deepStrictEqual(told, ['value 1', 'value 2', 'lost', 'value 3', 'lost']);
    });
  });

  it.effect('counts a route that refuses as lost, and says nothing of it', () => {
    return Effect.gen(function* () {
      const { logged, told } = yield* followed([refuses(404)], Duration.millis(500));

      assert.deepStrictEqual(told, ['lost']);
      assert.strictEqual(logged, '');
    });
  });

  it.effect.each([
    {
      lines: '"one"\n',
      name: 'a value of another shape',
      reason: 'SchemaError',
    },
    {
      lines: 'one\n',
      name: 'what is no JSON',
      reason: 'NdjsonError',
    },
  ])('counts a route that sends $name as lost, and warns of it without the value', ({ lines, reason }) => {
    return Effect.gen(function* () {
      const { logged, told } = yield* followed([sends(lines)], Duration.millis(500));

      assert.deepStrictEqual(told, ['lost']);
      assert.include(logged, 'WARN');
      assert.include(logged, reason);
      assert.notInclude(logged, 'one');
    });
  });

  it.effect('ends when it is interrupted, also where that crashes', () => {
    return Effect.gen(function* () {
      const waiting = Effect.ensuring(Effect.never, Effect.die('no such seat'));

      // The helper waits for the end of the follower.
      const { logged } = yield* followed([waiting], Duration.millis(500));

      assert.include(logged, 'no such seat');
    });
  });

  it.effect('counts a request that was interrupted by itself as lost, and asks the route again', () => {
    return Effect.gen(function* () {
      const { told } = yield* followed([Effect.interrupt, sends('"1"\n')], Duration.millis(1500));

      assert.deepStrictEqual(told, ['lost', 'value 1', 'lost']);
    });
  });

  it.effect('asks the route again where the page crashes over a loss, and logs that', () => {
    return Effect.gen(function* () {
      const { logged, told } = yield* followed([refuses(404), sends('"1"\n')], Duration.millis(1500), () => {
        Option.getOrThrow(Option.none());
      });

      assert.deepStrictEqual(told, ['lost', 'value 1', 'lost']);
      assert.include(logged, 'live_route_follower_crashed');
    });
  });

  it.effect('counts a crash as lost, logs it and asks the route again', () => {
    return Effect.gen(function* () {
      const { logged, told } = yield* followed([Effect.die('no such seat'), sends('"1"\n')], Duration.millis(1500));

      assert.deepStrictEqual(told, ['lost', 'value 1', 'lost']);
      assert.include(logged, 'ERROR');
      assert.include(logged, 'no such seat');
    });
  });
});
