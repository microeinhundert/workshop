import { Context, Schema } from 'effect';

import { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import type { EventBus } from '@/shared/model/domain-events';
import { GroupCountsSchema } from '@/shared/model/group-counts';
import { GenerationRefWire } from '@/shared/model/identity';

/**
 * What the generation use cases announce: a generation was submitted, completed or deleted, or a generation group
 * progressed. Each event carries ids, states and counts only.
 */
export const GenerationEventSchema = Schema.TaggedUnion({
  GenerationCompleted: { ref: GenerationRefWire },
  GenerationDeleted: { ref: GenerationRefWire },
  GenerationSubmitted: { ref: GenerationRefWire, status: GenerationStatusSchema },
  GroupProgressed: { counts: GroupCountsSchema, ref: GenerationRefWire },
});

/**
 * One event of the generations slice.
 */
export type GenerationEvent = typeof GenerationEventSchema.Type;

/**
 * The bus the generation use cases publish their events on.
 */
export class GenerationEvents extends Context.Service<GenerationEvents, EventBus<GenerationEvent>>()('flux-person-compose-studio/features/generations/model/generation-events/GenerationEvents') {}
