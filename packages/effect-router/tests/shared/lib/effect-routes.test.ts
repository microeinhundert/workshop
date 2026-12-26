import { assert, describe, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Deferred, Effect, ErrorReporter, Exit, Fiber, Ref, Schema, Scope, Stream } from 'effect';

import { RouteNotFound, RouteRedirect } from '#src/shared/model/route-failures.ts';
import { Greeting, greetingLayer, routes, served } from '#tests/helpers/served-routes.ts';

/**
 * Reads the body of an answer as text.
 */
const textOf = (response: Response) => {
  return Effect.promise(() => {
    return response.text();
  });
};

/**
 * A handler that says it started and then waits until it is interrupted, which it says too.
 */
const waitingHandler = Effect.fnUntraced(function* () {
  const started = yield* Deferred.make<void>();
  const interrupted = yield* Deferred.make<void>();

  const handle = routes.handler(() => {
    return Deferred.succeed(started, undefined).pipe(
      Effect.andThen(Effect.never),
      Effect.onInterrupt(() => {
        return Deferred.succeed(interrupted, undefined);
      }),
    );
  });

  return {
    handle,
    interrupted: Deferred.await(interrupted),
    started: Deferred.await(started),
  };
});

describe('Effect routes', () => {
  layer(greetingLayer)((it) => {
    it.effect('runs a handler with the services of the program that serves it', () => {
      return Effect.gen(function* () {
        const ask = yield* served({
          greeting: {
            loader: routes.handler(() => {
              return Greeting;
            }),
          },
        });

        const answer = yield* ask('greeting');

        const text = yield* textOf(answer);

        assert.strictEqual(text, 'Good evening');
      });
    });

    it.effect('sends the visitor on where a handler redirects', () => {
      return Effect.gen(function* () {
        const ask = yield* served({
          old: {
            loader: routes.handler(() => {
              return Effect.fail(
                RouteRedirect.make({
                  location: '/new',
                }),
              );
            }),
          },
        });

        const answer = yield* ask('old');

        assert.strictEqual(answer.status, 302);
        assert.strictEqual(answer.headers.get('Location'), '/new');
      });
    });

    it.effect('answers 404 where a handler has nothing at the address', () => {
      return Effect.gen(function* () {
        const ask = yield* served({
          gone: {
            loader: routes.handler(() => {
              return Effect.fail(RouteNotFound.make({}));
            }),
          },
        });

        const answer = yield* ask('gone');

        assert.strictEqual(answer.status, 404);
      });
    });

    it.effect('reports a crash and answers 500 without its cause', () => {
      return Effect.gen(function* () {
        const reported = yield* Ref.make<readonly string[]>([]);
        const services = yield* Effect.context();

        const reporter = ErrorReporter.layer([
          ErrorReporter.make(({ error }) => {
            Effect.runSyncWith(services)(Ref.update(reported, Array.append(error.message)));
          }),
        ]);

        const ask = yield* served({
          crash: {
            loader: routes.handler(() => {
              return Effect.die('the key is 1234');
            }),
          },
        }).pipe(provideBuilt(reporter));

        const answer = yield* ask('crash');

        const text = yield* textOf(answer);
        const errors = yield* Ref.get(reported);

        assert.strictEqual(answer.status, 500);
        assert.notInclude(text, '1234');
        assert.deepStrictEqual(errors, ['the key is 1234']);
      });
    });

    it.effect('interrupts a handler whose visitor left', () => {
      return Effect.gen(function* () {
        const waiting = yield* waitingHandler();
        const visit = yield* Scope.make();
        const signal = yield* Scope.provide(Effect.abortSignal, visit);

        const ask = yield* served({
          slow: {
            loader: waiting.handle,
          },
        });

        const asking = yield* ask('slow', {
          signal,
        }).pipe(Effect.exit, Effect.forkChild);

        yield* waiting.started;
        yield* Scope.close(visit, Exit.void);
        yield* waiting.interrupted;
        yield* Fiber.interrupt(asking);
      });
    });

    it.effect('interrupts the handlers still running when the program ends', () => {
      return Effect.gen(function* () {
        const waiting = yield* waitingHandler();
        const program = yield* Scope.make();

        const ask = yield* Scope.provide(
          served({
            slow: {
              loader: waiting.handle,
            },
          }),
          program,
        );

        const asking = yield* ask('slow').pipe(Effect.exit, Effect.forkChild);

        yield* waiting.started;
        yield* Scope.close(program, Exit.void);
        yield* waiting.interrupted;
        yield* Fiber.interrupt(asking);
      });
    });

    it.effect('sends each value of a live route on a line of its own', () => {
      return Effect.gen(function* () {
        const ask = yield* served({
          live: {
            loader: routes.live(
              Schema.Struct({
                at: Schema.FiniteFromString,
              }),
              () => {
                return Stream.make(
                  {
                    at: 0,
                  },
                  {
                    at: 1.5,
                  },
                );
              },
            ),
          },
        });

        const answer = yield* ask('live');

        assert.strictEqual(answer.headers.get('Content-Type'), 'application/x-ndjson');
        const text = yield* textOf(answer);

        assert.strictEqual(text, '{"at":"0"}\n{"at":"1.5"}\n');
      });
    });

    it.effect('ends a live route when the program ends', () => {
      return Effect.gen(function* () {
        const program = yield* Scope.make();

        const ask = yield* Scope.provide(
          served({
            live: {
              loader: routes.live(Schema.String, () => {
                return Stream.concat(Stream.make('first'), Stream.never);
              }),
            },
          }),
          program,
        );

        const answer = yield* ask('live');
        const reading = yield* Effect.forkChild(textOf(answer));

        yield* Scope.close(program, Exit.void);

        const text = yield* Fiber.join(reading);

        assert.strictEqual(text, '"first"\n');
      });
    });

    it.effect('lets a middleware change what the rest of the chain answers', () => {
      return Effect.gen(function* () {
        const ask = yield* served({
          greeting: {
            loader: routes.handler(() => {
              return Effect.succeed('Good evening');
            }),
            middleware: [
              routes.middleware(
                Effect.fnUntraced(function* (_, next) {
                  const answer = yield* next;

                  const greeting = yield* Greeting;

                  answer.headers.set('X-Greeting', greeting);

                  return answer;
                }),
              ),
            ],
          },
        });

        const answer = yield* ask('greeting');

        assert.strictEqual(answer.headers.get('X-Greeting'), 'Good evening');
      });
    });
  });
});
