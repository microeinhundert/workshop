import { Schema } from 'effect';

/**
 * The generation or group a deletion is confirmed for; a group names its size.
 */
export const DeletionTargetSchema = Schema.Union([
  Schema.Struct({ count: Schema.Int, draft_id: Schema.String, kind: Schema.Literal('bulk'), request_id: Schema.String }),
  Schema.Struct({ draft_id: Schema.String, kind: Schema.optionalKey(Schema.Literal('single')), request_id: Schema.String }),
]);

/**
 * The generation or group a deletion is confirmed for.
 */
export type DeletionTarget = typeof DeletionTargetSchema.Type;

/**
 * Explains what deleting a group removes and what it leaves alone.
 */
const GROUP_DESCRIPTION = 'This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded.';

/**
 * Explains what deleting a single generation removes and what it leaves alone.
 */
const GENERATION_DESCRIPTION = 'This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.';

/**
 * Identifies a target, so a dialog reopens only when a different target is chosen.
 */
export const targetKey = (target: DeletionTarget) => {
  return `${target.draft_id}/${target.request_id}`;
};

/**
 * The confirmation heading, naming the group size when a group is being deleted.
 */
export const deletionTitle = (target: DeletionTarget) => {
  if (target.kind === 'bulk') {
    return `Delete this ${target.count}-image group?`;
  }

  return 'Delete this generation?';
};

/**
 * What deleting the target removes and what it leaves alone.
 */
export const deletionDescription = (target: DeletionTarget) => {
  if (target.kind === 'bulk') {
    return GROUP_DESCRIPTION;
  }

  return GENERATION_DESCRIPTION;
};

/**
 * The labels of the buttons that keep or delete the target.
 */
export const deletionChoices = (target: DeletionTarget) => {
  if (target.kind === 'bulk') {
    return { confirm: 'Delete group', keep: 'Keep group' };
  }

  return { confirm: 'Delete generation', keep: 'Keep generation' };
};
