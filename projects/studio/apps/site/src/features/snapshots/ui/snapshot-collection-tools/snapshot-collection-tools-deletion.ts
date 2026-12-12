import type { Html } from '@effect/ui/html';
import { TrashIcon } from '@microeinhundert/studio-icons/shared/ui/trash.ts';
import { AlertModal } from '@microeinhundert/studio-ui/shared/ui/alert-modal/alert-modal.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { ModalIdSchema } from '@microeinhundert/studio-ui/shared/ui/modal/modal.ts';
import { Option } from 'effect';

import type { SnapshotCollection } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionToolsMessage } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools-messages.ts';

/**
 * Options of {@link SnapshotCollectionToolsDeletion}.
 */
export interface SnapshotCollectionToolsDeletionOptions {
  /**
   * The collection and whether the dialog is open.
   */
  readonly props: {
    readonly collection: SnapshotCollection;
    readonly isOpen: boolean;
  };
}

/**
 * What the delete dialog says of what it deletes: the collection's snapshots go with it, the favorites stay.
 */
const deletionDescription = ({ name, size }: SnapshotCollection) => {
  return `This deletes “${name}” and the ${size} snapshots listed in it. Snapshots you saved as favorites stay in your favorites.`;
};

/**
 * The alert dialog of the collection (`#delete-collection-dialog`), which asks before it deletes the collection with
 * the snapshots listed in it, under a trash icon: Keep closes it and the confirm asks for the deletion.
 */
const SnapshotCollectionToolsDialog = (h: Html.H<typeof SnapshotCollectionToolsMessage.Type>, options: SnapshotCollectionToolsDeletionOptions) => {
  return AlertModal(h, {
    icon: TrashIcon(h),
    onConfirm: SnapshotCollectionToolsMessage.ClickedConfirmDelete(),
    onKeep: SnapshotCollectionToolsMessage.KeptCollection(),
    props: {
      choiceIds: {
        confirm: 'confirm-delete-collection',
        keep: 'keep-collection',
      },
      confirmLabel: 'Delete collection',
      description: deletionDescription(options.props.collection),
      failure: Option.none(),
      id: ModalIdSchema.make('delete-collection-dialog'),
      isBusy: false,
      keepLabel: 'Keep collection',
      open: options.props.isOpen,
      title: 'Delete this collection?',
    },
  });
};

/**
 * The button that opens the delete dialog, and the dialog.
 */
export const SnapshotCollectionToolsDeletion = (h: Html.H<typeof SnapshotCollectionToolsMessage.Type>, options: SnapshotCollectionToolsDeletionOptions) => {
  return [
    ButtonControl(h, {
      onPress: SnapshotCollectionToolsMessage.ClickedDelete(),
      props: {
        type: 'button',
        variant: 'secondary',
      },
    })
      .id('delete-collection')
      .children(TrashIcon(h), 'Delete collection'),
    SnapshotCollectionToolsDialog(h, options),
  ];
};
