import { type Context, Effect, Layer, PubSub, Schema, Stream } from 'effect';

import type { DomainEvent, EventBus } from '@/shared/model/domain-events';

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
 * The in-memory event bus of one application runtime: an unbounded `PubSub` that drops events nobody subscribed to,
 * shut down with the runtime.
 */
export const domainEventBus = <Identifier, Event extends DomainEvent>(bus: Context.Key<Identifier, EventBus<Event>>) => {
  return Layer.effect(
    bus,
    Effect.gen(function* () {
      const pubsub = yield* PubSub.unbounded<Event>();
      yield* Effect.addFinalizer(() => {
        return PubSub.shutdown(pubsub);
      });

      return {
        publish: Effect.fn('DomainEvents.publish')(function* (event: Event) {
          yield* PubSub.publish(pubsub, event);
        }),
        subscribe: PubSub.subscribe(pubsub),
      };
    }),
  );
};

/**
 * The logging subscriber of a bus, started with the application runtime. It subscribes while the runtime is built, so
 * no event published afterwards is missed, and consumes on a fiber scoped to the runtime. The fiber only waits on the
 * bus: it holds no timer or I/O object, and each event resumes it on a microtask of the publishing request.
 */
const domainEventLog = <Identifier, Event extends DomainEvent, Encoded extends Readonly<Record<string, unknown>>>(bus: Context.Key<Identifier, EventBus<Event>>, schema: Schema.Codec<Event, Encoded>) => {
  const logDomainEvent = domainEventLogger(schema);

  return Layer.effectDiscard(
    Effect.gen(function* () {
      const events = yield* bus;
      const subscription = yield* events.subscribe;
      yield* Stream.fromSubscription(subscription).pipe(Stream.runForEach(logDomainEvent), Effect.forkScoped);
    }),
  );
};

/**
 * A slice's event bus together with its logging subscriber, as the application runtime starts them.
 */
export const loggedDomainEvents = <Identifier, Event extends DomainEvent, Encoded extends Readonly<Record<string, unknown>>>(bus: Context.Key<Identifier, EventBus<Event>>, schema: Schema.Codec<Event, Encoded>) => {
  return domainEventLog(bus, schema).pipe(Layer.provideMerge(domainEventBus(bus)));
};
