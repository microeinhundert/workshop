import { Schema, Struct } from 'effect';

import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { GenerationRefSchema, IdentifierSchema } from '@/shared/model/identity';

/**
 * The ids of the generation or group a deletion addresses, named as the views that offer the deletion name them.
 */
const ADDRESS_FIELDS = { draft_id: IdentifierSchema, request_id: IdentifierSchema };

/**
 * The generation or group a deletion is confirmed for; a group names its size.
 */
export const DeletionTargetSchema = Schema.TaggedUnion({
  Generation: ADDRESS_FIELDS,
  Group: { ...ADDRESS_FIELDS, count: Schema.Int },
});

/**
 * The generation or group a deletion is confirmed for.
 */
export type DeletionTarget = typeof DeletionTargetSchema.Type;

/**
 * The page a deletion is confirmed on: the gallery, or the page of one group.
 */
export type DeletionPage = 'gallery' | 'group';

/**
 * The deletion of one generation, addressed by its draft and request.
 */
export const generationDeletion = (generation: Omit<typeof DeletionTargetSchema.cases.Generation.Type, '_tag'>) => {
  return DeletionTargetSchema.cases.Generation.make(Struct.pick(generation, Struct.keys(ADDRESS_FIELDS)));
};

/**
 * The deletion of a whole group, addressed by its draft and request and naming its size.
 */
export const groupDeletion = (group: Omit<typeof DeletionTargetSchema.cases.Group.Type, '_tag'>) => {
  return DeletionTargetSchema.cases.Group.make(Struct.pick(group, ['count', 'draft_id', 'request_id']));
};

/**
 * The deletion a gallery card asks for: its group for a group card, otherwise its generation.
 */
export const cardDeletion = (card: typeof GenerationCardSchema.Type) => {
  if (card.kind === 'bulk') {
    return groupDeletion(card);
  }

  return generationDeletion(card);
};

/**
 * The generation reference a deletion target addresses, which its RPC deletes.
 */
export const deletionRef = (target: DeletionTarget) => {
  return GenerationRefSchema.make({ draftId: target.draft_id, requestId: target.request_id });
};

/**
 * Whether deleting the target removes what the page shows, so the page returns to the gallery: only deleting a group
 * from its own page does.
 */
export const leavesPage = (target: DeletionTarget, page: DeletionPage) => {
  return page === 'group' && DeletionTargetSchema.guards.Group(target);
};
