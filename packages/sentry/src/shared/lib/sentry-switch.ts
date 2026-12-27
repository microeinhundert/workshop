import { Context, Effect, Exit, Function, Layer, MutableRef, Option, Scope, Semaphore } from 'effect';
import { HttpClient } from 'effect/http';

import { makeSentryClient, SentryClient, type SentryClientPort } from '#src/shared/lib/sentry-client.ts';
import { parseSentryDsn } from '#src/shared/lib/sentry-dsn.ts';
import { layerInstrumentation } from '#src/shared/lib/sentry-instrumentation.ts';
import type { SentryOptions } from '#src/shared/lib/sentry-options.ts';

/**
 * Turns Sentry on and off while the program runs.
 */
interface SentrySwitchPort {
  /**
   * Turns Sentry off at once: throws away what is collected, stops the envelopes on their way and sends nothing more.
   */
  readonly turnOff: Effect.Effect<void>;
  /**
   * Turns Sentry on, with nothing of what happened before; does nothing while it is on.
   */
  readonly turnOn: Effect.Effect<void>;
}

/**
 * The switch of a program that sends to Sentry only while someone agrees to it.
 */
export class SentrySwitch extends Context.Service<SentrySwitch, SentrySwitchPort>()('@microeinhundert/sentry/shared/lib/sentry-switch/SentrySwitch') {}

/**
 * The client of a switch that is on, with the scope that holds everything it collected and every envelope on its way.
 */
interface OpenClient {
  readonly client: SentryClientPort;
  readonly scope: Scope.Closeable;
}

/**
 * What a switch holds: a client while it is on, and none otherwise.
 */
type SwitchState = MutableRef.MutableRef<Option.Option<OpenClient>>;

/**
 * Gives a switch a client of its own, unless it has one. Its DSN was read as the switch was built, so building it has
 * no failure left.
 */
const openClient = Effect.fnUntraced(function* (state: SwitchState, options: SentryOptions) {
  if (Option.isSome(MutableRef.get(state))) {
    return;
  }

  const scope = yield* Scope.make();
  const client = yield* makeSentryClient(options).pipe(Scope.provide(scope), Effect.orDie);

  MutableRef.set(
    state,
    Option.some({
      client,
      scope,
    }),
  );
});

/**
 * Takes the client from a switch, so that nothing reaches it any more, lets it settle, and closes it with whatever it
 * still holds.
 */
const closeClient = (state: SwitchState, settle: (client: SentryClientPort) => Effect.Effect<unknown>) => {
  return Effect.suspend(() => {
    return Option.match(MutableRef.getAndSet(state, Option.none()), {
      onNone: Function.constant(Effect.void),
      onSome: ({ client, scope }) => {
        return Effect.andThen(settle(client), Scope.close(scope, Exit.void));
      },
    });
  });
};

/**
 * Sends what a client has collected and waits up to its shutdown timeout for the envelopes in flight.
 */
const flushClient = (client: SentryClientPort) => {
  return client.flush(client.options.shutdownTimeout);
};

/**
 * The holder of the client of a switch: none while it is off.
 */
const holderOf = (state: SwitchState) => {
  return SentryClient.of({
    /**
     * The client, while the switch is on.
     */
    current: () => {
      return Option.map(MutableRef.get(state), ({ client }) => {
        return client;
      });
    },
  });
};

/**
 * Builds the switch of a set of options, off, with the holder of its client. A client exists only while it is on, so
 * nothing can be collected or sent at any other time. Closing the scope it is built in sends what a switch that is on
 * has collected, as closing `layer` does.
 */
const makeSentrySwitch = Effect.fnUntraced(function* (options: SentryOptions) {
  yield* parseSentryDsn(options.dsn);

  const httpClient = yield* HttpClient.HttpClient;
  const turns = yield* Semaphore.make(1);
  const state: SwitchState = MutableRef.make(Option.none());

  yield* Effect.addFinalizer(() => {
    return closeClient(state, flushClient);
  });

  return Context.make(SentryClient, holderOf(state)).pipe(
    Context.add(
      SentrySwitch,
      SentrySwitch.of({
        turnOff: closeClient(state, Function.constant(Effect.void)).pipe(turns.withPermits(1), Effect.uninterruptible),
        turnOn: openClient(state, options).pipe(Effect.provideService(HttpClient.HttpClient, httpClient), turns.withPermits(1), Effect.uninterruptible),
      }),
    ),
  );
});

/**
 * Sends the program's errors, spans and logs to Sentry only while its `SentrySwitch` is on, which it is not at first:
 * installs what `layer` installs and provides the switch. What happens while it is off is neither sent nor kept, so it
 * never leaves with a later report either, and a span that began while it was off, or before it was last turned off,
 * is part of no transaction.
 */
export const layerSwitch = (options: SentryOptions) => {
  return Layer.provideMerge(layerInstrumentation, Layer.effectContext(makeSentrySwitch(options)));
};
