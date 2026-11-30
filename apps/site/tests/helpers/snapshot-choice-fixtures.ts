import { HtmlLocator } from '@effect/ui/html/testing';
import { ToastIdSchema, Toasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { DateTime } from 'effect';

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
