import { Context, type Effect, type PubSub, Schema, type Scope } from 'effect';

import { GenerationRefWire } from '@/shared/model/identity';
import { GenerationStatusSchema } from '@/shared/model/image-provider';
import { GroupCountsSchema } from '@/shared/model/view-models';

/**
 * What happened in the Studio, as the use cases announce it: a generation was submitted, completed or deleted, a
 * generation group progressed, or the provider connection changed. Each event carries ids and states, never prompts,
 * images or credentials.
 */
export const DomainEventSchema = Schema.TaggedUnion({
  ConnectionChanged: { connected: Schema.Boolean },
  GenerationCompleted: { ref: GenerationRefWire },
  GenerationDeleted: { ref: GenerationRefWire },
  GenerationSubmitted: { ref: GenerationRefWire, status: GenerationStatusSchema },
  GroupProgressed: { counts: GroupCountsSchema, ref: GenerationRefWire },
});

/**
 * One event of the Studio domain.
 */
export type DomainEvent = typeof DomainEventSchema.Type;

/**
 * The Studio's event bus: use cases publish domain events, and subscribers receive every event published after they
 * subscribed. Application-wide, so it carries no request-bound state.
 */
export class DomainEvents extends Context.Service<
  DomainEvents,
  {
    readonly publish: (event: DomainEvent) => Effect.Effect<void>;
    readonly subscribe: Effect.Effect<PubSub.Subscription<DomainEvent>, never, Scope.Scope>;
  }
>()('flux-person-compose-studio/shared/model/domain-events/DomainEvents') {}
