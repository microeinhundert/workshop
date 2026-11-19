import type { Effect, PubSub, Scope } from 'effect';

/**
 * What a slice announces about its state: a tagged value carrying ids and states, never prompts, images or
 * credentials.
 */
export interface DomainEvent {
  readonly _tag: string;
}

/**
 * A slice's event bus: use cases publish the slice's domain events, and subscribers receive every event published
 * after they subscribed. Application-wide, so it carries no request-bound state.
 */
export interface EventBus<Event extends DomainEvent> {
  readonly publish: (event: Event) => Effect.Effect<void>;
  readonly subscribe: Effect.Effect<PubSub.Subscription<Event>, never, Scope.Scope>;
}
