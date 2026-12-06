import type { Html } from '@effect/ui/html';
import { TrashIcon } from '@microeinhundert/studio-icons/shared/ui/trash.ts';
import { isBusy, type MutationProgress, progressFailure } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { AlertModal } from '@microeinhundert/studio-ui/shared/ui/alert-modal/alert-modal.ts';
import { ModalIdSchema } from '@microeinhundert/studio-ui/shared/ui/modal/modal.ts';
import { Option } from 'effect';

import { deletionChoices, deletionDescription, deletionTitle } from '#src/features/generations/model/deletion-copy.ts';
import { groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { type GroupPageContentProps, shownGroup } from '#src/pages/groups/group-page/group-page-content.ts';
import { GroupPageMessage } from '#src/pages/groups/group-page/group-page-messages.ts';

/**
 * Props of {@link GroupPageDeletion}: whether the delete dialog is open, and the progress of the deletion.
 */
export interface GroupPageDeletionProps {
  readonly isDeleting: boolean;
  readonly progress: MutationProgress;
}

/**
 * Props of {@link GroupPageDeletionDialog}: the group it deletes, and what the dialog shows.
 */
interface GroupPageDeletionDialogProps extends GroupPageDeletionProps {
  readonly group: typeof GroupStateSchema.Type;
}

/**
 * Options of {@link GroupPageDeletionDialog}.
 */
interface GroupPageDeletionDialogOptions {
  /**
   * The props of {@link GroupPageDeletionDialog}.
   */
  readonly props: GroupPageDeletionDialogProps;
}

/**
 * Props of {@link GroupPageDeletion}: the page's content, and what the dialog shows.
 */
interface GroupPageDeletionPartProps {
  readonly content: GroupPageContentProps;
  readonly deletion: GroupPageDeletionProps;
}

/**
 * Options of {@link GroupPageDeletion}.
 */
export interface GroupPageDeletionOptions {
  /**
   * The props of {@link GroupPageDeletion}.
   */
  readonly props: GroupPageDeletionPartProps;
}

/**
 * The alert dialog of the group (`#delete-group-dialog`), which asks before it deletes the group with every image in
 * it, under a trash icon: Keep closes it, the confirm deletes the group, and why a deletion failed shows in it as an
 * alert; both are off while the deletion runs.
 */
const GroupPageDeletionDialog = (h: Html.H<typeof GroupPageMessage.Type>, options: GroupPageDeletionDialogOptions) => {
  const { group, isDeleting, progress } = options.props;
  const target = groupDeletion(group);
  const choices = deletionChoices(target);

  return AlertModal(h, {
    icon: TrashIcon(h),
    onConfirm: GroupPageMessage.ClickedConfirmDeleteGroup(),
    onKeep: GroupPageMessage.KeptGroup(),
    props: {
      choiceIds: {
        confirm: 'confirm',
        keep: 'cancel',
      },
      confirmLabel: choices.confirm,
      description: deletionDescription(target),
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
export const GroupPageDeletion = (h: Html.H<typeof GroupPageMessage.Type>, options: GroupPageDeletionOptions) => {
  const { content, deletion } = options.props;

  return Option.toArray(
    Option.map(shownGroup(content), (group) => {
      return GroupPageDeletionDialog(h, {
        props: {
          ...deletion,
          group,
        },
      });
    }),
  );
};
