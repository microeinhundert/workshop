import { Context, Schema } from 'effect';

import { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import { GroupCountsSchema } from '@/features/generations/model/group-counts';
import type { EventBus } from '@/shared/model/domain-events';
import { GenerationRefSchema } from '@/shared/model/identifiers';

/**
 * What the generation use cases announce: a generation was submitted, completed or deleted, or a generation group
 * progressed. Each event carries ids, states and counts only.
 */
export const GenerationEventSchema = Schema.TaggedUnion({
  GenerationCompleted: { ref: GenerationRefSchema },
  GenerationDeleted: { ref: GenerationRefSchema },
  GenerationSubmitted: { ref: GenerationRefSchema, status: GenerationStatusSchema },
  GroupProgressed: { counts: GroupCountsSchema, ref: GenerationRefSchema },
});

/**
 * One event of the generations slice.
 */
export type GenerationEvent = typeof GenerationEventSchema.Type;

/**
 * The bus the generation use cases publish their events on.
 */
export class GenerationEvents extends Context.Service<GenerationEvents, EventBus<GenerationEvent>>()('flux-person-compose-studio/features/generations/model/generation-events/GenerationEvents') {}
