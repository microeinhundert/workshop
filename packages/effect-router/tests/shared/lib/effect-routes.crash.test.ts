import { assert, describe, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Cause, Deferred, Effect, Exit, Fiber, Function, Option, Schema, Scope, Stream } from 'effect';

import { searchOf } from '#src/shared/lib/route-input.ts';
import { RouteInputInvalid, RouteNotFound, RouteRedirect } from '#src/shared/model/route-failures.ts';
import { reportedErrors } from '#tests/helpers/reported-errors.ts';
import { greetingLayer, routes, served } from '#tests/helpers/served-routes.ts';

/**
 * What React Router answers with for an error it did not expect, which a crash the package translated never is.
 */
const UNEXPECTED = 'Unexpected Server Error';

/**
 * Reads the body of an answer to its end: nothing where it breaks off.
 */
const readToEnd = (response: Response) => {
  return Effect.tryPromise({
    catch: Function.constant(''),
    try: () => {
      return response.text();
    },
  }).pipe(Effect.orElseSucceed(Function.constant('')));
};

/**
 * Throws in the place of a handler that should have returned its Effect or its Stream.
 */
const throwing = (): never => {
  return Effect.runSync(Effect.die('the key is 1234'));
};

/**
 * Reads what no address of these tests has.
 */
const readPage = searchOf(
  Schema.Struct({
    page: Schema.FiniteFromString,
  }),
);

/**
 * A call with a name of its own that crashes.
 */
const reserve = Effect.fn('Seats.reserve')(function* () {
  return yield* Effect.die('no such row');
});

/**
 * Asks a route served with an error reporter: gives the answer, its body and what was reported.
 */
const askedOnce = Effect.fnUntraced(function* (module: Parameters<typeof served>[0][string]) {
  const { errors, messages, reporter } = yield* reportedErrors();

  const ask = yield* served({
    crash: module,
  }).pipe(provideBuilt(reporter));

  const answer = yield* ask('crash');
  const body = yield* readToEnd(answer);

  return {
    answer,
    body,
    errors: yield* errors,
    messages: yield* messages,
  };
});

describe('Effect routes that crash', () => {
  layer(greetingLayer)((it) => {
    it.effect.each([
      {
        module: {
          loader: routes.handler(() => {
            return Effect.die('the key is 1234');
          }),
        },
        name: 'a handler that dies',
      },
      {
        module: {
          loader: routes.handler(throwing),
        },
        name: 'a handler that throws before it returns',
      },
      {
        module: {
          loader: routes.live(Schema.String, throwing),
        },
        name: 'a live route that throws before it returns',
      },
      {
        module: {
          loader: routes.handler(() => {
            return Effect.succeed('Good evening');
          }),
          middleware: [routes.middleware(throwing)],
        },
        name: 'a middleware that throws before it returns',
      },
    ])('reports $name, and answers 500 without the cause', ({ module }) => {
      return Effect.gen(function* () {
        const { answer, body, messages } = yield* askedOnce(module);

        assert.strictEqual(answer.status, 500);
        assert.notInclude(body, UNEXPECTED);
        assert.notInclude(body, '1234');
        assert.deepStrictEqual(messages, ['the key is 1234']);
      });
    });

    it.effect('reports what React Router caught itself, as the crash of a component is', () => {
      return Effect.gen(function* () {
        const { answer, messages } = yield* askedOnce({
          loader: throwing,
        });

        assert.strictEqual(answer.status, 500);
        assert.deepStrictEqual(messages, ['the key is 1234']);
      });
    });

    it.effect('reports nothing where a route answers that it has nothing', () => {
      return Effect.gen(function* () {
        const { answer, messages } = yield* askedOnce({
          loader: routes.handler(() => {
            return Effect.fail(RouteNotFound.make({}));
          }),
        });

        assert.strictEqual(answer.status, 404);
        assert.deepStrictEqual(messages, []);
      });
    });

    it.effect('reports every defect of a crash with the trace of the call that raised it', () => {
      return Effect.gen(function* () {
        const { errors, messages } = yield* askedOnce({
          loader: routes.handler(() => {
            return Effect.ensuring(reserve(), Effect.die('no such seat'));
          }),
        });

        assert.deepStrictEqual(messages, ['no such row', 'no such seat']);
        assert.include(errors[0]?.error.stack, 'Seats.reserve');
      });
    });

    it.effect('reports a finalizer that crashes after its handler failed, and answers 500', () => {
      return Effect.gen(function* () {
        const { answer, messages } = yield* askedOnce({
          loader: routes.handler(() => {
            return Effect.ensuring(Effect.fail(RouteNotFound.make({})), Effect.die('no such seat'));
          }),
        });

        assert.strictEqual(answer.status, 500);
        assert.include(messages, 'no such seat');
      });
    });

    it.effect.each([
      {
        name: 'a handler that makes refused input a defect',
        read: Effect.orDie,
      },
      {
        name: 'a crash beside refused input',
        read: Effect.ensuring(Effect.die('no such seat')),
      },
    ])('reports $name without what the visitor sent', ({ read }) => {
      return Effect.gen(function* () {
        const { answer, errors } = yield* askedOnce({
          loader: routes.handler((args) => {
            return read(readPage(args));
          }),
        });

        assert.strictEqual(answer.status, 500);

        deepStrictEqual(
          Option.map(Array.head(errors), ({ cause }) => {
            return Cause.squash(cause);
          }),
          Option.some(
            RouteInputInvalid.make({
              part: 'search',
            }),
          ),
        );
      });
    });

    it.effect('reports a redirect to what no header can hold, and answers 500', () => {
      return Effect.gen(function* () {
        const { answer, messages } = yield* askedOnce({
          loader: routes.handler(() => {
            return Effect.fail(
              RouteRedirect.make({
                location: '/new\n/old',
              }),
            );
          }),
        });

        assert.strictEqual(answer.status, 500);
        assert.lengthOf(messages, 1);
      });
    });

    it.effect('reports a finalizer that crashes while its handler is interrupted, and answers 500', () => {
      return Effect.gen(function* () {
        const { messages, reporter } = yield* reportedErrors();
        const started = yield* Deferred.make<void>();
        const program = yield* Scope.make();

        const ask = yield* served({
          slow: {
            loader: routes.handler(() => {
              return Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never), Effect.ensuring(Effect.die('no such seat')));
            }),
          },
        }).pipe(provideBuilt(reporter), Scope.provide(program));

        const asking = yield* Effect.forkChild(ask('slow'));

        yield* Deferred.await(started);
        yield* Scope.close(program, Exit.void);
        const answer = yield* Fiber.join(asking);
        const body = yield* readToEnd(answer);
        const reported = yield* messages;

        assert.strictEqual(answer.status, 500);
        assert.notInclude(body, UNEXPECTED);
        assert.deepStrictEqual(reported, ['no such seat']);
      });
    });

    it.effect('reports a finalizer of a live route that crashes when the program ends', () => {
      return Effect.gen(function* () {
        const { messages, reporter } = yield* reportedErrors();
        const program = yield* Scope.make();

        const ask = yield* served({
          live: {
            loader: routes.live(Schema.String, () => {
              return Stream.make('first').pipe(Stream.concat(Stream.never), Stream.ensuring(Effect.die('no such seat')));
            }),
          },
        }).pipe(provideBuilt(reporter), Scope.provide(program));

        yield* ask('live');
        yield* Scope.close(program, Exit.void);
        const reported = yield* messages;

        assert.deepStrictEqual(reported, ['no such seat']);
      });
    });

    it.effect.each([
      {
        message: 'no such seat',
        name: 'crashes',
        values: () => {
          return Stream.concat(Stream.make('first'), Stream.die('no such seat'));
        },
      },
      {
        message: 'at most 5',
        name: 'sends a value its schema cannot write',
        values: () => {
          return Stream.make('first', 'the second');
        },
      },
      {
        message: 'no such seat',
        name: 'crashes in a finalizer',
        values: () => {
          return Stream.ensuring(Stream.make('first'), Effect.die('no such seat'));
        },
      },
    ])('reports a live route that $name', ({ message, values }) => {
      return Effect.gen(function* () {
        const { messages } = yield* askedOnce({
          loader: routes.live(Schema.String.check(Schema.isMaxLength(5)), values),
        });

        assert.lengthOf(messages, 1);
        assert.include(messages[0], message);
      });
    });
  });
});
