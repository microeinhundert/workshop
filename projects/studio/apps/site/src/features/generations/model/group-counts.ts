import { Schema } from 'effect';

import { GenerationPhaseSchema } from '#src/features/generations/model/generation-status.ts';

/**
 * Number of members of a generation group in each phase.
 */
export const GroupCountsSchema = Schema.Record(GenerationPhaseSchema, Schema.Int);

/**
 * Number of members of a generation group in each phase.
 */
export type GroupCounts = typeof GroupCountsSchema.Type;
