import { Effect, Layer, PubSub, Schema, Stream } from 'effect';

import { type DomainEvent, DomainEvents, DomainEventSchema } from '@/shared/model/domain-events';

/**
 * Encodes a domain event into the plain fields its log entry is annotated with.
 */
const encodeDomainEvent = Schema.encodeEffect(DomainEventSchema);

/**
 * Logs one domain event: its tag is the message and its encoded fields are the annotations.
 */
const logDomainEvent = Effect.fn('DomainEvents.log')(
  function* (event: DomainEvent) {
    const fields = yield* encodeDomainEvent(event);
    yield* Effect.logInfo(event._tag).pipe(Effect.annotateLogs(fields));
  },
  Effect.catchTag('SchemaError', () => {
    return Effect.logWarning('domain_event_unencodable');
  }),
);

/**
 * The in-memory event bus of one application runtime: an unbounded `PubSub` that drops events nobody subscribed to,
 * shut down with the runtime.
 */
export const domainEventBus = Layer.effect(
  DomainEvents,
  Effect.gen(function* () {
    const pubsub = yield* PubSub.unbounded<DomainEvent>();
    yield* Effect.addFinalizer(() => {
      return PubSub.shutdown(pubsub);
    });

    return {
      publish: Effect.fn('DomainEvents.publish')(function* (event: DomainEvent) {
        yield* PubSub.publish(pubsub, event);
      }),
      subscribe: PubSub.subscribe(pubsub),
    };
  }),
);

/**
 * The logging subscriber, started with the application runtime. It subscribes while the runtime is built, so no
 * event published afterwards is missed, and consumes on a fiber scoped to the runtime. The fiber only waits on the
 * bus: it holds no timer or I/O object, and each event resumes it on a microtask of the publishing request.
 */
export const domainEventLog = Layer.effectDiscard(
  Effect.gen(function* () {
    const events = yield* DomainEvents;
    const subscription = yield* events.subscribe;
    yield* Stream.fromSubscription(subscription).pipe(Stream.runForEach(logDomainEvent), Effect.forkScoped);
  }),
);
