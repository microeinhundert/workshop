import type { AlertDialogParts } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { CloseIcon } from '@microeinhundert/studio-icons/shared/ui/close.ts';

import { IconButton } from '#src/shared/ui/icon-button/icon-button.ts';

import styles from '#src/shared/ui/modal-head/modal-head.module.css';

/**
 * Props of {@link ModalHead}: the dialog's title and the name of its close button.
 */
export interface ModalHeadProps {
  readonly closeLabel: string;
  readonly title: string;
}

/**
 * Options of {@link ModalHead}.
 */
export interface ModalHeadOptions {
  /**
   * The parts of the kit's dialog.
   */
  readonly parts: AlertDialogParts;
  /**
   * The props of the head.
   */
  readonly props: ModalHeadProps;
}

/**
 * The head of a modal's panel: its title, as the kit's `title` part, and in the same row the quiet close button, as the
 * kit's `close` part, which looks like the close button of a sheet.
 */
export const ModalHead = <Msg>(h: Html.H<Msg>, options: ModalHeadOptions) => {
  const { parts: dialog } = options;

  return h.div.class(styles.head).children(
    dialog.title(h.h2.class(styles.title)).children(options.props.title),
    dialog
      .close(
        IconButton(h, {
          props: {
            label: options.props.closeLabel,
            quiet: true,
            type: 'button',
          },
        }),
      )
      .children(CloseIcon(h)),
  );
};
