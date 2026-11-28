import type { Html } from '@effect/ui/html';
import { TrashIcon } from '@studio/icons/views/trash.ts';
import { isBusy, type MutationProgress, progressFailure } from '@studio/ui/lib/mutation-progress.ts';
import { AlertModal } from '@studio/ui/primitives/alert-modal/alert-modal.ts';
import { ModalIdSchema } from '@studio/ui/primitives/modal/modal.ts';
import { Option } from 'effect';

import { deletionChoices, deletionDescription, deletionTitle } from '#src/features/generations/model/deletion-copy.ts';
import { groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { type GroupPageContentProps, shownGroup } from '#src/features/results/ui/group-page/group-page-content.ts';
import { GroupPageMessage } from '#src/features/results/ui/group-page/group-page-messages.ts';

/**
 * What the delete dialog shows: whether it is open, and the progress of the deletion.
 */
export interface GroupPageDeletionProps {
  readonly isDeleting: boolean;
  readonly progress: MutationProgress;
}

/**
 * The alert dialog of the group (`#delete-group-dialog`), which asks before it deletes the group with every image in
 * it, under a trash icon: Keep closes it, the confirm deletes the group, and why a deletion failed shows in it as an
 * alert; both are off while the deletion runs.
 */
const GroupPageDeletionDialog = (h: Html.H<typeof GroupPageMessage.Type>, group: typeof GroupStateSchema.Type, { isDeleting, progress }: GroupPageDeletionProps) => {
  const target = groupDeletion(group);
  const choices = deletionChoices(target);

  return AlertModal(h, {
    icon: TrashIcon(h),
    onConfirm: GroupPageMessage.ClickedConfirmDeleteGroup(),
    onKeep: GroupPageMessage.ClickedKeepGroup(),
    props: {
      choiceIds: {
        confirm: 'confirm',
        keep: 'cancel',
      },
      confirmLabel: choices.confirm,
      description: deletionDescription(target),
      eyebrow: 'MANAGE GENERATION',
      failure: progressFailure(progress),
      id: ModalIdSchema.make('delete-group-dialog'),
      isBusy: isBusy(progress),
      keepLabel: choices.keep,
      open: isDeleting,
      title: deletionTitle(target),
    },
  });
};

/**
 * The delete dialog of the group the page shows; none while the group loads or failed, which "Delete group" is not
 * offered for.
 */
export const GroupPageDeletion = (h: Html.H<typeof GroupPageMessage.Type>, content: GroupPageContentProps, props: GroupPageDeletionProps) => {
  return Option.toArray(
    Option.map(shownGroup(content), (group) => {
      return GroupPageDeletionDialog(h, group, props);
    }),
  );
};
