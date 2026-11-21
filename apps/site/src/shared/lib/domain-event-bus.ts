import { type Context, Effect, Layer, PubSub, Schema } from 'effect';

import type { DomainEvent, EventBus } from '#src/shared/model/domain-events.ts';

/**
 * Logs one domain event of the given schema: its tag is the message and its encoded fields are the annotations.
 */
const domainEventLogger = <Event extends DomainEvent, Encoded extends Readonly<Record<string, unknown>>>(schema: Schema.Codec<Event, Encoded>) => {
  const encodeDomainEvent = Schema.encodeEffect(schema);

  return Effect.fn('DomainEvents.log')(
    function* (event: Event) {
      const fields = yield* encodeDomainEvent(event);
      yield* Effect.logInfo(event._tag).pipe(Effect.annotateLogs(fields));
    },
    Effect.catchTag('SchemaError', () => {
      return Effect.logWarning('domain_event_unencodable');
    }),
  );
};

/**
 * An in-memory event bus: an unbounded `PubSub` that drops events nobody subscribed to, shut down with the scope it
 * is made in.
 */
const makeEventBus = Effect.fnUntraced(function* <Event extends DomainEvent>() {
  const pubsub = yield* PubSub.unbounded<Event>();
  yield* Effect.addFinalizer(() => {
    return PubSub.shutdown(pubsub);
  });

  const bus: EventBus<Event> = {
    publish: Effect.fn('DomainEvents.publish')(function* (event: Event) {
      yield* PubSub.publish(pubsub, event);
    }),
    subscribe: PubSub.subscribe(pubsub),
  };

  return bus;
});

/**
 * The in-memory event bus of one application runtime, shut down with the runtime.
 */
export const domainEventBus = <Identifier, Event extends DomainEvent>(bus: Context.Key<Identifier, EventBus<Event>>) => {
  return Layer.effect(bus, makeEventBus<Event>());
};

/**
 * A slice's event bus that also logs every event it publishes. The log line is written by the request that
 * publishes the event, before subscribers receive it, so it carries that request's log annotations and the runtime
 * keeps no background fiber alive between requests.
 */
export const loggedDomainEvents = <Identifier, Event extends DomainEvent, Encoded extends Readonly<Record<string, unknown>>>(bus: Context.Key<Identifier, EventBus<Event>>, schema: Schema.Codec<Event, Encoded>) => {
  const logDomainEvent = domainEventLogger(schema);

  return Layer.effect(
    bus,
    Effect.map(makeEventBus<Event>(), (events): EventBus<Event> => {
      return {
        publish: (event) => {
          return Effect.andThen(logDomainEvent(event), events.publish(event));
        },
        subscribe: events.subscribe,
      };
    }),
  );
};
