import type { Html } from '@effect/ui/html';
import { DownloadIcon } from '@microeinhundert/studio-icons/shared/ui/download.ts';
import { TrashIcon } from '@microeinhundert/studio-icons/shared/ui/trash.ts';
import { AlertModal } from '@microeinhundert/studio-ui/shared/ui/alert-modal/alert-modal.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { ModalIdSchema } from '@microeinhundert/studio-ui/shared/ui/modal/modal.ts';
import { Function, Option } from 'effect';

import { selectionSummary } from '#src/features/results/model/image-selection.ts';
import { LibrarySelectionMessage } from '#src/features/results/ui/library-selection/library-selection-messages.ts';

import styles from '#src/features/results/ui/library-selection/library-selection-bar.module.css';

/**
 * Props of {@link LibrarySelectionBar}: how many images are selected, whether the delete dialog is open, whether a
 * download or a deletion is in flight, and the notice of the last one that could not finish, if any.
 */
export interface LibrarySelectionBarProps {
  readonly count: number;
  readonly isBusy: boolean;
  readonly isDeleting: boolean;
  readonly notice: Option.Option<string>;
}

/**
 * Options of {@link LibrarySelectionBar}.
 */
export interface LibrarySelectionBarOptions {
  /**
   * The props of the bar.
   */
  readonly props: LibrarySelectionBarProps;
}

/**
 * What the delete dialog says of what it deletes.
 */
const deletionDescription = (count: number) => {
  if (count === 1) {
    return 'This deletes the selected image from your library. This cannot be undone.';
  }

  return `This deletes the ${count} selected images from your library. This cannot be undone.`;
};

/**
 * The alert dialog (`#delete-images-dialog`) that asks before the selected images are deleted: Keep closes it and the
 * confirm deletes them, busy until the deletion ends.
 */
const LibrarySelectionDialog = (h: Html.H<typeof LibrarySelectionMessage.Type>, options: LibrarySelectionBarOptions) => {
  const { count, isBusy, isDeleting } = options.props;

  return AlertModal(h, {
    icon: TrashIcon(h),
    onConfirm: LibrarySelectionMessage.ConfirmedDelete(),
    onKeep: LibrarySelectionMessage.KeptImages(),
    props: {
      choiceIds: {
        confirm: 'confirm-delete-images',
        keep: 'keep-images',
      },
      confirmLabel: 'Delete images',
      description: deletionDescription(count),
      failure: Option.none(),
      id: ModalIdSchema.make('delete-images-dialog'),
      isBusy,
      keepLabel: 'Keep images',
      open: isDeleting,
      title: count === 1 ? 'Delete this image?' : 'Delete these images?',
    },
  });
};

/**
 * The notice of what the last download or deletion could not finish, announced as an alert; nothing while all went
 * well.
 */
const LibrarySelectionNotice = (h: Html.H<typeof LibrarySelectionMessage.Type>, options: LibrarySelectionBarOptions) => {
  return Option.match(options.props.notice, {
    onNone: Function.constant([]),
    onSome: (text) => {
      return [h.p.attr('role', 'alert').class(styles.notice).children(text)];
    },
  });
};

/**
 * Options of {@link LibrarySelectionAction}.
 */
interface LibrarySelectionActionOptions {
  /**
   * The message a press sends.
   */
  readonly onPress: typeof LibrarySelectionMessage.Type;
  /**
   * Whether the action is off, and how its button looks.
   */
  readonly props: {
    readonly isOff: boolean;
    readonly variant: 'primary' | 'secondary';
  };
}

/**
 * One action of the bar, a button that may stay focusable while it is off.
 */
const LibrarySelectionAction = (h: Html.H<typeof LibrarySelectionMessage.Type>, options: LibrarySelectionActionOptions) => {
  return ButtonControl(h, {
    onPress: options.onPress,
    props: {
      disabled: options.props.isOff,
      focusableWhenDisabled: true,
      type: 'button',
      variant: options.props.variant,
    },
  });
};

/**
 * The button of the bar that leaves the selection, off while a download or a deletion runs.
 */
const LibrarySelectionDone = (h: Html.H<typeof LibrarySelectionMessage.Type>, options: LibrarySelectionBarOptions) => {
  return LibrarySelectionAction(h, {
    onPress: LibrarySelectionMessage.ClickedDone(),
    props: {
      isOff: options.props.isBusy,
      variant: 'primary',
    },
  })
    .id('done-selecting')
    .children('Done');
};

/**
 * The actions on the selected images: download and delete, off while no image is selected and while one runs.
 */
const LibrarySelectionActions = (h: Html.H<typeof LibrarySelectionMessage.Type>, options: LibrarySelectionBarOptions) => {
  const { count, isBusy } = options.props;
  const isOff = count === 0 || isBusy;

  return [
    LibrarySelectionAction(h, {
      onPress: LibrarySelectionMessage.ClickedDownload(),
      props: {
        isOff,
        variant: 'secondary',
      },
    })
      .id('download-images')
      .children(DownloadIcon(h), 'Download'),
    LibrarySelectionAction(h, {
      onPress: LibrarySelectionMessage.ClickedDelete(),
      props: {
        isOff,
        variant: 'secondary',
      },
    })
      .id('delete-images')
      .children(TrashIcon(h), 'Delete'),
  ];
};

/**
 * The bar of the selection: how many images are selected, what the last action could not finish and the actions on
 * them, over the dialog that asks before the images are deleted.
 */
export const LibrarySelectionBar = (h: Html.H<typeof LibrarySelectionMessage.Type>, options: LibrarySelectionBarOptions) => {
  return h.div.class(styles.bar).children(
    h.div
      .attr('role', 'toolbar')
      .attr('aria-label', 'Selected images')
      .class(styles.pill)
      .children(h.p.attr('role', 'status').class(styles.summary).children(selectionSummary(options.props.count)), ...LibrarySelectionNotice(h, options), ...LibrarySelectionActions(h, options), LibrarySelectionDone(h, options)),
    LibrarySelectionDialog(h, options),
  );
};
