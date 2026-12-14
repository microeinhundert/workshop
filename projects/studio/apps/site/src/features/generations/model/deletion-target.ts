import { Function, Match, Option, Predicate, Schema, Struct } from 'effect';

import { GENERATION_REF_KEYS, type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * The generation or group a deletion is confirmed for, by its generation reference; a group names its size.
 */
export const DeletionTargetSchema = Schema.TaggedUnion({
  Generation: GenerationRefSchema.fields,
  Group: {
    ...GenerationRefSchema.fields,
    count: Schema.Int,
  },
});

/**
 * The generation or group a deletion is confirmed for.
 */
export type DeletionTarget = typeof DeletionTargetSchema.Type;

/**
 * The deletion of one generation, addressed by its draft and request.
 */
export const generationDeletion = (generation: Omit<typeof DeletionTargetSchema.cases.Generation.Type, '_tag'>) => {
  return DeletionTargetSchema.cases.Generation.make(Struct.pick(generation, GENERATION_REF_KEYS));
};

/**
 * The deletion of a whole group, addressed by its draft and request and naming its size.
 */
export const groupDeletion = (group: Omit<typeof DeletionTargetSchema.cases.Group.Type, '_tag'>) => {
  return DeletionTargetSchema.cases.Group.make(Struct.pick(group, ['count', ...GENERATION_REF_KEYS]));
};
