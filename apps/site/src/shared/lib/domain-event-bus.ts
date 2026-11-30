import { type Context, Effect, Layer, PubSub, Schema } from 'effect';

import type { DomainEvent, EventBus } from '#src/shared/model/domain-events.ts';

/**
 * Logs one domain event of the given schema as the `domain_event_published` event, annotated with its encoded fields,
 * its `_tag` among them.
 */
const domainEventLogger = <
  Event extends DomainEvent,
  Encoded extends {
    readonly [key: string]: unknown;
  },
>(
  schema: Schema.Codec<Event, Encoded>,
) => {
  const encodeDomainEvent = Schema.encodeEffect(schema);

  return Effect.fn('DomainEvents.log')(
    function* (event: Event) {
      const fields = yield* encodeDomainEvent(event);
      yield* Effect.logInfo('domain_event_published').pipe(Effect.annotateLogs(fields));
    },
    Effect.catchTag('SchemaError', () => {
      return Effect.logWarning('domain_event_unencodable');
    }),
  );
};

/**
 * The event bus that publishes to a `PubSub` and subscribes to it.
 */
const eventBusOver = <Event extends DomainEvent>(pubsub: PubSub.PubSub<Event>): EventBus<Event> => {
  return {
    publish: Effect.fn('DomainEvents.publish')(function* (event: Event) {
      yield* PubSub.publish(pubsub, event);
    }),
    subscribe: PubSub.subscribe(pubsub),
  };
};

/**
 * An in-memory event bus: an unbounded `PubSub` that drops events nobody subscribed to, shut down with the scope it
 * is made in.
 */
const makeEventBus = <Event extends DomainEvent>() => {
  return Effect.map(Effect.acquireRelease(PubSub.unbounded<Event>(), PubSub.shutdown), eventBusOver);
};

/**
 * A slice's event bus that also logs every event it publishes. The log line is written by the request that
 * publishes the event, before subscribers receive it, so it carries that request's log annotations and the runtime
 * keeps no background fiber alive between requests.
 */
export const loggedDomainEvents = <
  Identifier,
  Event extends DomainEvent,
  Encoded extends {
    readonly [key: string]: unknown;
  },
>(
  bus: Context.Key<Identifier, EventBus<Event>>,
  schema: Schema.Codec<Event, Encoded>,
) => {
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
