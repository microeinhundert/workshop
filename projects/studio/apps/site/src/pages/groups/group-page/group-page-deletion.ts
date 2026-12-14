import type { Html } from '@effect/ui/html';
import { TrashIcon } from '@microeinhundert/studio-icons';
import { AlertModal, ModalIdSchema } from '@microeinhundert/studio-ui';
import { Option } from 'effect';

import { deletionChoices, deletionDescription, deletionTitle } from '#src/features/generations/model/deletion-copy.ts';
import { groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { type GroupPageContentProps, shownGroup } from '#src/pages/groups/group-page/group-page-content.ts';
import { GroupPageMessage } from '#src/pages/groups/group-page/group-page-messages.ts';
import { type Confirmation, confirmationFailure, isOpen, isRunning } from '#src/shared/model/confirmation.ts';

/**
 * Props of {@link GroupPageDeletionDialog}: the group it deletes, and where the dialog and the deletion stand.
 */
interface GroupPageDeletionDialogProps {
  readonly deletion: Confirmation;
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
 * Props of {@link GroupPageDeletion}: the page's content, and where the dialog and the deletion stand.
 */
interface GroupPageDeletionPartProps {
  readonly content: GroupPageContentProps;
  readonly deletion: Confirmation;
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
  const { deletion, group } = options.props;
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
      failure: confirmationFailure(deletion),
      id: ModalIdSchema.make('delete-group-dialog'),
      isBusy: isRunning(deletion),
      keepLabel: choices.keep,
      open: isOpen(deletion),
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
          deletion,
          group,
        },
      });
    }),
  );
};
