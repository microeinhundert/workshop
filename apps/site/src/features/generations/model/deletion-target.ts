import { Schema, Struct } from 'effect';

import { GenerationCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { GENERATION_REF_KEYS, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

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
 * The page a deletion is confirmed on: the library, the page of one group, or the page of one result.
 */
export type DeletionPage = 'gallery' | 'group' | 'result';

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

/**
 * The deletion a gallery card asks for: its group for a group card, otherwise its generation.
 */
export const cardDeletion = GenerationCardSchema.match({
  group: groupDeletion,
  single: generationDeletion,
});

/**
 * The generation reference a deletion target addresses, which its RPC deletes.
 */
export const deletionRef = (target: DeletionTarget) => {
  return Struct.pick(target, GENERATION_REF_KEYS);
};

/**
 * Whether deleting the target removes what the page shows, so the page returns to the library: deleting anything from
 * a result page, or a group from its own page, does.
 */
export const leavesPage = (target: DeletionTarget, page: DeletionPage) => {
  return page === 'result' || (page === 'group' && DeletionTargetSchema.guards.Group(target));
};
