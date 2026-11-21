import { Function } from 'effect';

import { DeletionTargetSchema } from '#src/features/generations/model/deletion-target.ts';

/**
 * Explains what deleting a group removes and what it leaves alone.
 */
const GROUP_DESCRIPTION = 'This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded.';

/**
 * Explains what deleting a single generation removes and what it leaves alone.
 */
const GENERATION_DESCRIPTION = 'This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.';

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
  Generation: Function.constant({
    confirm: 'Delete generation',
    keep: 'Keep generation',
  }),
  Group: Function.constant({
    confirm: 'Delete group',
    keep: 'Keep group',
  }),
});
