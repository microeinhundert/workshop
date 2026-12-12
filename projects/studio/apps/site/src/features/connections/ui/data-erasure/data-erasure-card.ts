import type { Html } from '@effect/ui/html';
import { TrashIcon } from '@microeinhundert/studio-icons/shared/ui/trash.ts';
import { isBusy, type MutationProgress, progressFailure } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { AlertModal } from '@microeinhundert/studio-ui/shared/ui/alert-modal/alert-modal.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { ModalIdSchema } from '@microeinhundert/studio-ui/shared/ui/modal/modal.ts';

import { ERASE_CHOICES, ERASE_DESCRIPTION, ERASE_HEADING, ERASE_SUMMARY, ERASE_TITLE } from '#src/features/connections/model/erasure-copy.ts';
import { DataErasureMessage } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';

import styles from '#src/features/connections/ui/data-erasure/data-erasure.module.css';

/**
 * Props of {@link DataErasureCard}: whether the dialog is open, and the progress of the erasure.
 */
export interface DataErasureCardProps {
  readonly isAsking: boolean;
  readonly progress: MutationProgress;
}

/**
 * Options of {@link DataErasureCard}.
 */
export interface DataErasureCardOptions {
  /**
   * The props of {@link DataErasureCard}.
   */
  readonly props: DataErasureCardProps;
}

/**
 * The alert dialog (`#erase-all-dialog`), which asks before everything is erased: Keep closes it, the confirm erases,
 * and why an erasure failed shows in it as an alert; both are off while the erasure runs.
 */
const DataErasureDialog = (h: Html.H<typeof DataErasureMessage.Type>, options: DataErasureCardOptions) => {
  const { isAsking, progress } = options.props;

  return AlertModal(h, {
    icon: TrashIcon(h),
    onConfirm: DataErasureMessage.ClickedConfirmErase(),
    onKeep: DataErasureMessage.KeptData(),
    props: {
      choiceIds: {
        confirm: 'confirm',
        keep: 'cancel',
      },
      confirmLabel: ERASE_CHOICES.confirm,
      description: ERASE_DESCRIPTION,
      failure: progressFailure(progress),
      id: ModalIdSchema.make('erase-all-dialog'),
      isBusy: isBusy(progress),
      keepLabel: ERASE_CHOICES.keep,
      open: isAsking,
      title: ERASE_TITLE,
    },
  });
};

/**
 * The card that offers the erasure (`#erase-all`) and the dialog that confirms it.
 */
export const DataErasureCard = (h: Html.H<typeof DataErasureMessage.Type>, options: DataErasureCardOptions) => {
  return h.section
    .id('data-erasure')
    .class(styles.card)
    .children(
      h.h2.class(styles.heading).children(ERASE_HEADING),
      h.p.class(styles.summary).children(ERASE_SUMMARY),
      ButtonControl(h, {
        onPress: DataErasureMessage.ClickedErase(),
        props: {
          type: 'button',
          variant: 'text',
        },
      })
        .id('erase-all')
        .children(ERASE_CHOICES.confirm),
      DataErasureDialog(h, options),
    );
};
