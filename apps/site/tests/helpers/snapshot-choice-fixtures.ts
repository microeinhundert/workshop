import { HtmlLocator } from '@effect/ui/html/testing';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import { ToastIdSchema, Toasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { DateTime, Option } from 'effect';

import { type SnapshotChoice, SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { ReadRejectionTime, SaveSnapshotChoice } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The first snapshot of the gallery.
 */
export const ADA = commonsSnapshotTakenOn(1, '2025-01-01');

/**
 * The second snapshot of the gallery.
 */
export const BEN = commonsSnapshotTakenOn(2, '2025-01-02');

/**
 * The gallery's one page of two snapshots.
 */
export const PAGE = {
  scan: CLEAN_SCAN,
  snapshots: [ADA, BEN],
};

/**
 * The tile of a snapshot, by its title.
 */
export const tileOf = (title: string) => {
  return HtmlLocator.role('button', {
    name: `Open ${title}`,
  });
};

/**
 * Ada's snapshot saved as a favorite.
 */
export const ADA_SAVED = {
  licenceCheckedAt: DateTime.makeUnsafe(0),
  notes: '',
  savedAt: DateTime.makeUnsafe(0),
  snapshot: ADA,
};

/**
 * Ben's snapshot saved as a favorite after Ada's.
 */
export const BEN_SAVED = {
  ...ADA_SAVED,
  savedAt: DateTime.makeUnsafe(1),
  snapshot: BEN,
};

/**
 * The toast that tells Ada's snapshot was rejected.
 */
export const ADA_REJECTED = Toasts.show({
  id: ToastIdSchema.make('snapshot-rejected:commons:1'),
  message: 'Snapshot rejected',
  tone: 'undo',
});

/**
 * The toast that tells Ben's snapshot was rejected.
 */
export const BEN_REJECTED = Toasts.show({
  id: ToastIdSchema.make('snapshot-rejected:commons:2'),
  message: 'Snapshot rejected',
  tone: 'undo',
});

/**
 * The time of the press that every rejection of the examples is chosen at.
 */
export const PRESSED_AT = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * The choice to save Ada's snapshot as a favorite.
 */
export const ADA_FAVORITE = SnapshotChoiceSchema.cases.Favorite.make({
  id: ADA.id,
  snapshot: ADA,
});

/**
 * The choice to take Ada's favorite back.
 */
export const ADA_UNFAVORITE = SnapshotChoiceSchema.cases.Favorite.make({
  id: ADA.id,
});

/**
 * The choice to reject Ada's snapshot.
 */
export const ADA_REJECTION = SnapshotChoiceSchema.cases.Rejection.make({
  chosenAt: PRESSED_AT,
  id: ADA.id,
  isRejected: true,
});

/**
 * The choice to save the rating and notes the lightbox asks to save for Ada's snapshot.
 */
export const ADA_ASSESSMENT = SnapshotChoiceSchema.cases.Assessment.make({
  id: ADA.id,
  notes: 'Wide pavement',
  rating: 4,
});

/**
 * The choice to reject Ben's snapshot.
 */
export const BEN_REJECTION = SnapshotChoiceSchema.cases.Rejection.make({
  chosenAt: PRESSED_AT,
  id: BEN.id,
  isRejected: true,
});

/**
 * The command the page issues to save a choice.
 */
export const saving = (choice: SnapshotChoice) => {
  return SaveSnapshotChoice.make({
    choice,
  });
};

/**
 * The message the page hears once a choice is saved.
 */
export const saved = (choice: SnapshotChoice) => {
  return SnapshotsPageMessage.CompletedSaveSnapshotChoice({
    choice,
    failure: Option.none(),
  });
};

/**
 * The message the page hears once a choice could not be saved, with the message of the failure.
 */
export const failedSaving = (choice: SnapshotChoice, message: string) => {
  return SnapshotsPageMessage.CompletedSaveSnapshotChoice({
    choice,
    failure: Option.some(message),
  });
};

/**
 * The command the page issues to read the time of a press of the reject key or button.
 */
export const readingTime = (rejection: { readonly id: SnapshotId; readonly isRejected: boolean }) => {
  return ReadRejectionTime.make({
    id: rejection.id,
    isRejected: rejection.isRejected,
  });
};

/**
 * The message the page hears once the time of a press is read: the time {@link PRESSED_AT}.
 */
export const readTime = (rejection: { readonly id: SnapshotId; readonly isRejected: boolean }) => {
  return SnapshotsPageMessage.CompletedReadRejectionTime({
    chosenAt: PRESSED_AT,
    id: rejection.id,
    isRejected: rejection.isRejected,
  });
};
