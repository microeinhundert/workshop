import { Context, Schema } from 'effect';

import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { GroupCountsSchema } from '#src/features/generations/model/group-counts.ts';
import type { EventBus } from '#src/shared/model/domain-events.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the generation use cases announce: a generation was submitted, completed, deleted, marked a favorite or
 * unmarked, or a generation group progressed. Each event carries ids, states and counts only.
 */
export const GenerationEventSchema = Schema.TaggedUnion({
  GenerationCompleted: {
    ref: GenerationRefSchema,
  },
  GenerationDeleted: {
    ref: GenerationRefSchema,
  },
  GenerationFavorited: {
    ref: GenerationRefSchema,
  },
  GenerationSubmitted: {
    ref: GenerationRefSchema,
    status: GenerationStatusSchema,
  },
  GenerationUnfavorited: {
    ref: GenerationRefSchema,
  },
  GroupProgressed: {
    counts: GroupCountsSchema,
    ref: GenerationRefSchema,
  },
});

/**
 * One event of the generations slice.
 */
type GenerationEvent = typeof GenerationEventSchema.Type;

/**
 * The bus the generation use cases publish their events on.
 */
export class GenerationEvents extends Context.Service<GenerationEvents, EventBus<GenerationEvent>>()('@microeinhundert/studio-site/features/generations/model/generation-events/GenerationEvents') {}
