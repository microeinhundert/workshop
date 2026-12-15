import type { Html } from '@effect/ui/html';
import { TrashIcon } from '@microeinhundert/studio-icons';
import { AlertModal, ButtonControl, ModalIdSchema } from '@microeinhundert/studio-ui';
import { Option } from 'effect';

import { ERASE_BLOCKED_REASON, ERASE_CHOICES, ERASE_DESCRIPTION, ERASE_HEADING, ERASE_SUMMARY, ERASE_TITLE } from '#src/features/connections/model/erasure-copy.ts';
import { DataErasureMessage } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';
import { type Confirmation, confirmationFailure, isOpen, isRunning } from '#src/shared/model/confirmation.ts';

import styles from '#src/features/connections/ui/data-erasure/data-erasure.module.css';

/**
 * Props of {@link DataErasureCard}: where the dialog and the erasure it confirms stand, and whether the page is busy
 * with a key change, which turns the button that opens the dialog off.
 */
export interface DataErasureCardProps {
  readonly erasure: Confirmation;
  readonly isBlocked: boolean;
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
 * What the dialog's alert says: why the erasure failed, else, while a key change blocks the page, why the confirm is
 * off.
 */
const dialogMessage = (props: DataErasureCardProps) => {
  return Option.orElse(confirmationFailure(props.erasure), () => {
    return Option.liftPredicate(ERASE_BLOCKED_REASON, () => {
      return props.isBlocked;
    });
  });
};

/**
 * The alert dialog (`#erase-all-dialog`), which asks before everything is erased: Keep closes it, the confirm erases,
 * and why an erasure failed shows in it as an alert; both are off while the erasure runs, and the confirm is off, with
 * its reason, while the page changes the key.
 */
const DataErasureDialog = (h: Html.H<typeof DataErasureMessage.Type>, options: DataErasureCardOptions) => {
  const { erasure, isBlocked } = options.props;

  return AlertModal(h, {
    icon: TrashIcon(h),
    onConfirm: DataErasureMessage.ClickedConfirmErase(),
    onKeep: DataErasureMessage.KeptData(),
    props: {
      choiceIds: {
        confirm: 'confirm',
        keep: 'cancel',
      },
      confirmDisabled: isBlocked,
      confirmLabel: ERASE_CHOICES.confirm,
      description: ERASE_DESCRIPTION,
      failure: dialogMessage(options.props),
      id: ModalIdSchema.make('erase-all-dialog'),
      isBusy: isRunning(erasure),
      keepLabel: ERASE_CHOICES.keep,
      open: isOpen(erasure),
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
          disabled: options.props.isBlocked,
          type: 'button',
          variant: 'text',
        },
      })
        .id('erase-all')
        .children(ERASE_CHOICES.confirm),
      DataErasureDialog(h, options),
    );
};
