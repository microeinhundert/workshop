import type { View } from '@effect/ui';
import { AlertDialog, type AlertDialogParts } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { Function, Option } from 'effect';

import { ButtonControl } from '#src/shared/ui/button/button.ts';
import { type ModalId, ModalPanel } from '#src/shared/ui/modal/modal.ts';

import styles from '#src/shared/ui/alert-modal/alert-modal.module.css';

/**
 * The ids of the keep and confirm choices of an {@link AlertModal}, for a page whose selectors name them.
 */
export interface AlertChoiceIds {
  readonly confirm: string;
  readonly keep: string;
}

/**
 * What the confirmed action is: `danger` destroys something, as the default does, `primary` spends or submits something
 * without destroying anything.
 */
export type AlertTone = 'danger' | 'primary';

/**
 * Props of {@link AlertModal}: whether it is open, the id of its `<dialog>`, generated when left out, and the ids of
 * its choices, none when left out, for a page whose selectors name them, its copy, whether the confirmed action is in
 * flight and how its last attempt failed.
 */
export interface AlertModalProps {
  readonly choiceIds?: AlertChoiceIds;
  /**
   * Whether the confirm choice is off beside the keep choice, as while something else blocks the action; `false` when
   * left out.
   */
  readonly confirmDisabled?: boolean;
  readonly confirmLabel: string;
  readonly description: string;
  readonly failure: Option.Option<string>;
  readonly id?: ModalId;
  readonly isBusy: boolean;
  readonly keepLabel: string;
  readonly open: boolean;
  readonly title: string;
  /**
   * What the confirmed action is; `danger` when left out.
   */
  readonly tone?: AlertTone;
}

/**
 * Options of {@link AlertModal}: the caller's mark, the key that tells it apart from the other dialogs of its parent,
 * if it has any, its props and the messages of its two choices.
 */
export interface AlertModalOptions<Msg> {
  readonly icon: View.Content<Msg>;
  readonly key?: string;
  readonly onConfirm: Msg;
  readonly onKeep: Msg;
  readonly props: AlertModalProps;
}

/**
 * Options of {@link AlertModalChoices} and {@link AlertModalContent}: the alert's options and the kit's parts.
 */
interface AlertModalPartOptions<Msg> extends AlertModalOptions<Msg> {
  /**
   * The parts of the kit's dialog.
   */
  readonly parts: AlertDialogParts;
}

/**
 * The keep and confirm choices, with the ids the caller gave, both disabled while the action is in flight and the
 * confirm also while `confirmDisabled`; the keep choice, the least destructive, has focus when the alert opens.
 */
const AlertModalChoices = <Msg>(h: Html.H<Msg>, options: AlertModalPartOptions<Msg>) => {
  const { parts: alertDialog } = options;
  const { choiceIds, confirmDisabled = false, confirmLabel, isBusy, keepLabel, tone = 'danger' } = options.props;

  return h.div.class(styles.actions).children(
    alertDialog
      .initialFocus(
        ButtonControl(h, {
          onPress: options.onKeep,
          props: {
            disabled: isBusy,
            variant: 'secondary',
          },
        }).attr('id', choiceIds?.keep),
      )
      .children(keepLabel),
    ButtonControl(h, {
      onPress: options.onConfirm,
      props: {
        disabled: isBusy || confirmDisabled,
        variant: tone,
      },
    })
      .attr('id', choiceIds?.confirm)
      .children(confirmLabel),
  );
};

/**
 * What the panel of an alert shows: the caller's mark, the title, the description, the failure of the last
 * attempt and the choices.
 */
const AlertModalContent = <Msg>(h: Html.H<Msg>, options: AlertModalPartOptions<Msg>) => {
  const { parts: alertDialog } = options;
  const { description, failure, title, tone } = options.props;

  return [
    h.span
      .attr('aria-hidden', 'true')
      .class(styles.icon, tone === 'primary' && styles.primary)
      .children(options.icon),
    alertDialog.title(h.h2.class(styles.title)).children(title),
    alertDialog.description(h.p.class(styles.text)).children(description),
    h.p.attr('role', 'alert').class(styles.text, styles.error).children(Option.getOrUndefined(failure)),
    AlertModalChoices(h, options),
  ];
};

/**
 * A confirmation on Effect UI kit's `AlertDialog`, destructive unless its `tone` is `primary`, which holds the caller's
 * mark in a danger ring (an accent ring for `primary`), the title and the description that name the alert, the failure
 * of the last attempt announced as an alert, and the keep and confirm choices. It is always modal and a press outside
 * asks nothing; Escape sends `onKeep` like the keep choice, and focus goes back to what had it before the alert opened
 * as the close starts. It veils what is behind it even when drawn inside another dialog, such as an image viewer, whose
 * nested dialogs the kit draws without a backdrop. Keep its props while it closes, since it stays on screen until its
 * close has played out.
 */
export const AlertModal = <Msg>(h: Html.H<Msg>, options: AlertModalOptions<Msg>) => {
  return AlertDialog(h, {
    key: options.key,
    onEmit: {
      RequestedClose: () => {
        return options.onKeep;
      },
      RequestedOpen: Function.constUndefined,
      Settled: Function.constUndefined,
    },
    props: {
      forceRenderBackdrop: true,
      id: options.props.id,
      open: options.props.open,
    },
    view: (alertDialog) => {
      const parts = {
        ...options,
        parts: alertDialog,
      };

      return ModalPanel(h, {
        parts: alertDialog,
        view: AlertModalContent(h, parts),
      });
    },
  });
};
