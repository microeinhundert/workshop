import { assert, describe, layer } from '@effect/vitest';
import { Array, Deferred, Effect, Exit, Ref, Schema, Scope, Stream } from 'effect';

import { greetingLayer, routes, served } from '#tests/helpers/served-routes.ts';

/**
 * A program whose services are released with its scope, and the order in which what it ran came to an end.
 */
const endingProgram = Effect.fnUntraced(function* () {
  const ended = yield* Ref.make<readonly string[]>([]);
  const program = yield* Scope.make();

  yield* Scope.addFinalizer(program, Ref.update(ended, Array.append('services')));

  return {
    close: Scope.close(program, Exit.void),
    ended: Ref.get(ended),
    program,
    /**
     * A finalizer that takes several turns, as one that talks to a file or a process does.
     */
    slowEnd: Effect.yieldNow.pipe(
      Effect.repeat({
        times: 20,
      }),
      Effect.andThen(Ref.update(ended, Array.append('route'))),
    ),
  };
});

describe('Effect routes of a program that closes', () => {
  layer(greetingLayer)((it) => {
    // Completing the `Deferred` runs this test on at once, so the program closes in the handler's first step.
    it.effect('releases the services once the handlers have ended', () => {
      return Effect.gen(function* () {
        const { close, ended, program, slowEnd } = yield* endingProgram();
        const started = yield* Deferred.make<void>();

        const ask = yield* Scope.provide(
          served({
            slow: {
              loader: routes.handler(() => {
                return Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never), Effect.ensuring(slowEnd));
              }),
            },
          }),
          program,
        );

        yield* Effect.forkChild(ask('slow'));
        yield* Deferred.await(started);
        yield* close;
        const order = yield* ended;

        assert.deepStrictEqual(order, ['route', 'services']);
      });
    });

    it.effect('releases the services once the live routes have ended, also one nobody read', () => {
      return Effect.gen(function* () {
        const { close, ended, program, slowEnd } = yield* endingProgram();

        const ask = yield* Scope.provide(
          served({
            live: {
              loader: routes.live(Schema.String, () => {
                return Stream.make('first', 'second').pipe(Stream.concat(Stream.never), Stream.ensuring(slowEnd));
              }),
            },
          }),
          program,
        );

        yield* ask('live');
        yield* close;
        const order = yield* ended;

        assert.deepStrictEqual(order, ['route', 'services']);
      });
    });

    it.effect('closes after the reader of a live route left', () => {
      return Effect.gen(function* () {
        const { close, ended, program, slowEnd } = yield* endingProgram();

        const ask = yield* Scope.provide(
          served({
            live: {
              loader: routes.live(Schema.String, () => {
                return Stream.ensuring(Stream.never, slowEnd);
              }),
            },
          }),
          program,
        );

        const answer = yield* ask('live');

        yield* Effect.promise(() => {
          return answer.body?.cancel() ?? Promise.resolve();
        });

        yield* close;
        const order = yield* ended;

        assert.deepStrictEqual(order, ['route', 'services']);
      });
    });

    it.effect('runs no handler once it is closed', () => {
      return Effect.gen(function* () {
        const { close, ended, program, slowEnd } = yield* endingProgram();

        const ask = yield* Scope.provide(
          served({
            late: {
              loader: routes.handler(() => {
                return slowEnd;
              }),
            },
          }),
          program,
        );

        yield* close;
        const answer = yield* ask('late');
        const order = yield* ended;

        assert.strictEqual(answer.status, 500);
        assert.deepStrictEqual(order, ['services']);
      });
    });
  });
});
