import { ERASURE_GRACE_TEXT } from '#src/shared/model/erasure-rule.ts';

/**
 * The question the erasure dialog asks.
 */
export const ERASE_TITLE = 'Delete all your data?';

/**
 * What erasing removes, and that nothing brings it back.
 */
export const ERASE_DESCRIPTION = `This permanently removes every draft, generated image, uploaded photo and preview, your snapshot favorites, ratings and collections, and your saved key. It cannot be undone. It does not cancel or refund a BFL job. A generation started in the last ${ERASURE_GRACE_TEXT} has to finish first.`;

/**
 * The labels of the buttons that keep or erase the data.
 */
export const ERASE_CHOICES = {
  confirm: 'Delete everything',
  keep: 'Keep my data',
};

/**
 * The heading of the card that offers the erasure.
 */
export const ERASE_HEADING = 'Delete my data';

/**
 * What the card says about the erasure before it is asked for.
 */
export const ERASE_SUMMARY = 'Remove everything Studio stores for you: drafts, images, uploaded photos, snapshot choices and your saved key.';

/**
 * The confirmation shown once everything was erased.
 */
export const ERASED_NOTICE = 'All your data was deleted.';

/**
 * Why the dialog cannot confirm while the saved key is being changed.
 */
export const ERASE_BLOCKED_REASON = 'Your key is being changed. Delete your data once that is done.';
