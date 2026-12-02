import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { ToastIdSchema, Toasts } from '@microeinhundert/studio-ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Option, Predicate } from 'effect';

import type { SnapshotChoice } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { undoRejectionToastId } from '#src/features/snapshots/model/snapshot-undo-toast.ts';

/**
 * The toast that tells a snapshot was rejected and offers to undo it.
 */
export const rejectedToast = (id: SnapshotId) => {
  return Toasts.show({
    id: ToastIdSchema.make(undoRejectionToastId(id)),
    message: 'Snapshot rejected',
    tone: 'undo',
  });
};

/**
 * The id of the toast that says whether the last copy of a snapshot ID worked: a new copy replaces it.
 */
const COPY_TOAST = ToastIdSchema.make('snapshot-id-copy');

/**
 * The toast that says whether a snapshot's ID was copied, or asks the person to copy it by hand.
 */
export const copyToast = (isCopied: boolean) => {
  if (isCopied) {
    return Toasts.show({
      id: COPY_TOAST,
      message: 'Snapshot ID copied',
      tone: 'success',
    });
  }

  return Toasts.show({
    id: COPY_TOAST,
    message: 'The ID could not be copied. Select it and copy it by hand.',
    tone: 'failure',
  });
};

/**
 * The toast that tells a save of a favorite, a rejection, the search defaults or a collection failed: a new one
 * replaces it.
 */
export const choiceFailureToast = (message: string) => {
  return Toasts.show({
    id: ToastIdSchema.make('snapshot-choice-failure'),
    message,
    tone: 'failure',
  });
};

/**
 * The toast a save of a choice ends with: why it failed, or the offer to undo a rejection that was saved; none for
 * another choice that was saved.
 */
export const choiceToast = (choice: SnapshotChoice, failure: Option.Option<string>) => {
  return Option.match(failure, {
    onNone: () => {
      if (!Predicate.isTagged(choice, 'Rejection') || !choice.isRejected) {
        return Option.none();
      }

      return Option.some(rejectedToast(choice.id));
    },
    onSome: (message) => {
      return Option.some(choiceFailureToast(message));
    },
  });
};

/**
 * The id of the toast that says the next page of the gallery could not be loaded.
 */
const LOAD_FAILURE_TOAST = ToastIdSchema.make('snapshot-load-failure');

/**
 * The toast that tells why the next page of the gallery could not be loaded, which a person who pressed Next in the
 * lightbox cannot see in the gallery behind it.
 */
export const loadFailureToast = (message: string) => {
  return Toasts.show({
    id: LOAD_FAILURE_TOAST,
    message,
    tone: 'failure',
  });
};
