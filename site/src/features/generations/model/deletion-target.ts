import { Function, Schema, Struct } from 'effect';

import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';

/**
 * The generation or group a deletion is confirmed for; a group names its size.
 */
export const DeletionTargetSchema = Schema.TaggedUnion({
  Generation: { draft_id: Schema.String, request_id: Schema.String },
  Group: { count: Schema.Int, draft_id: Schema.String, request_id: Schema.String },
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
 * Explains what deleting a group removes and what it leaves alone.
 */
const GROUP_DESCRIPTION = 'This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded.';

/**
 * Explains what deleting a single generation removes and what it leaves alone.
 */
const GENERATION_DESCRIPTION = 'This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.';

/**
 * The deletion of one generation, addressed by its draft and request.
 */
export const generationDeletion = (generation: { readonly draft_id: string; readonly request_id: string }) => {
  return DeletionTargetSchema.cases.Generation.make(Struct.pick(generation, ['draft_id', 'request_id']));
};

/**
 * The deletion of a whole group, addressed by its draft and request and naming its size.
 */
export const groupDeletion = (group: { readonly count: number; readonly draft_id: string; readonly request_id: string }) => {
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
 * The confirmation heading, naming the group size when a group is being deleted.
 */
export const deletionTitle = DeletionTargetSchema.match({
  Generation: Function.constant('Delete this generation?'),
  Group: (group) => {
    return `Delete this ${group.count}-image group?`;
  },
});

/**
 * What deleting the target removes and what it leaves alone.
 */
export const deletionDescription = DeletionTargetSchema.match({
  Generation: Function.constant(GENERATION_DESCRIPTION),
  Group: Function.constant(GROUP_DESCRIPTION),
});

/**
 * The labels of the buttons that keep or delete the target.
 */
export const deletionChoices = DeletionTargetSchema.match({
  Generation: Function.constant({ confirm: 'Delete generation', keep: 'Keep generation' }),
  Group: Function.constant({ confirm: 'Delete group', keep: 'Keep group' }),
});

/**
 * Whether deleting the target removes what the page shows, so the page returns to the gallery: only deleting a group
 * from its own page does.
 */
export const leavesPage = (target: DeletionTarget, page: DeletionPage) => {
  return page === 'group' && DeletionTargetSchema.guards.Group(target);
};
