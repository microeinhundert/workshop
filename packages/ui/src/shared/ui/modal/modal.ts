import { View } from '@effect/ui';
import { type AlertDialogParts, Dialog } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { Option, Schema } from 'effect';

import { InertPage } from '#src/shared/ui/modal/inert-page.ts';

import styles from '#src/shared/ui/modal/modal.module.css';

/**
 * The id of a modal's `<dialog>`, which a page picks when its selectors name the dialog.
 */
export const ModalIdSchema = Schema.NonEmptyString.pipe(Schema.brand('ModalId'));

/**
 * The id of a modal's `<dialog>`, as {@link ModalIdSchema} reads it.
 */
export type ModalId = typeof ModalIdSchema.Type;

/**
 * Props of {@link Modal}: whether it is open, which the caller owns, and the id of its `<dialog>`, generated when left
 * out, for a page whose selectors name the dialog.
 */
export interface ModalProps {
  readonly id?: ModalId;
  readonly open: boolean;
}

/**
 * What the view of a {@link Modal} or an {@link AlertModal} gets: the parts and plain values of Effect UI kit's
 * `Dialog`, such as `trigger`, `title`, `description`, `close` and `initialFocus`.
 */
export type ModalParts = AlertDialogParts;

/**
 * Options of {@link ModalPopup}: the kit's `parts`.
 */
export interface ModalPopupOptions {
  readonly parts: ModalParts;
}

/**
 * The popup of a modal, as the kit's `popup` part on a `<div>`: while the modal is open the page behind it is inert
 * ({@link InertPage}), so a view that draws its own panel takes its popup from here.
 */
export const ModalPopup = <Msg>(h: Html.H<Msg>, options: ModalPopupOptions) => {
  const { parts: dialog } = options;

  return dialog.popup(
    h.div.onMount(
      InertPage({
        open: dialog.open,
      }),
    ),
  );
};

/**
 * Props of {@link ModalPanel}: whether it is wide.
 */
export interface ModalPanelProps {
  readonly isWide: boolean;
}

/**
 * Options of {@link ModalPanel}: the kit's `parts`, its `props`, a standard panel while it has none, and the content of
 * the panel, its `view`.
 */
export interface ModalPanelOptions<Msg, Requirements> {
  readonly parts: ModalParts;
  readonly props?: ModalPanelProps;
  readonly view: View.Children<Msg, Requirements>;
}

/**
 * The glass panel of a modal, centred over a veil of the page, with its `view` in it: scaling up and fading in as it
 * opens and back out as it closes, without motion under reduced motion, on a {@link ModalPopup}. A wide panel, for a form of
 * many fields, is as wide as `--size-dialog-wide` and, on a phone, docks to the bottom of the screen as a sheet. It
 * draws nothing while the modal is closed.
 */
export const ModalPanel = <Msg, Requirements>(h: Html.H<Msg>, options: ModalPanelOptions<Msg, Requirements>) => {
  const { parts: dialog } = options;

  return Option.match(Option.fromUndefinedOr(dialog.portal(h.dialog)), {
    onNone: () => {
      return View.text('');
    },
    onSome: (portal) => {
      return portal.children(
        dialog.backdrop(h.div.class(styles.backdrop)),
        dialog.viewport(h.div.class(styles.viewport)).children(
          ModalPopup(h, {
            parts: dialog,
          })
            .class(styles.popup, options.props?.isWide === true && styles.wide)
            .children(options.view),
        ),
      );
    },
  });
};

/**
 * Options of {@link Modal}: the key that tells it apart from the other dialogs of its parent, if it has any (a scene
 * addresses it by that key); the messages it sends, its props and its view.
 */
export interface ModalOptions<Msg, Requirements> {
  readonly key?: string;
  readonly onClose: Msg;
  readonly onClosed?: Msg;
  readonly onOpen?: Msg;
  readonly props: ModalProps;
  readonly view: (dialog: ModalParts) => View.Content<Msg, Requirements>;
}

/**
 * A modal dialog on Effect UI kit's `Dialog`: while `open`, the
 * page behind takes no presses, does not scroll and is hidden from screen readers (inert, from the
 * {@link ModalPopup} the panel is drawn on), and focus moves in and stays
 * inside; Escape, a press outside and the `close` part send `onClose`, the dialog's `trigger` sends `onOpen`, and
 * the end of a close, once its exit has played out, sends `onClosed`. As
 * the close starts, focus goes back to the trigger that opened it, or else to what had focus before. The view draws
 * the trigger, if any, and the panel with {@link ModalPanel}, from the parts; keep what the panel shows in props
 * while it closes, since it stays on screen until its close has played out.
 */
export const Modal = <Msg, Requirements>(h: Html.H<Msg>, options: ModalOptions<Msg, Requirements>) => {
  return Dialog(h, {
    key: options.key,
    onEmit: {
      RequestedClose: () => {
        return options.onClose;
      },
      RequestedOpen: () => {
        return options.onOpen;
      },
      Settled: ({ open }) => {
        return Option.fromUndefinedOr(options.onClosed).pipe(
          Option.filter(() => {
            return !open;
          }),
          Option.getOrUndefined,
        );
      },
    },
    props: {
      id: options.props.id,
      open: options.props.open,
    },
    view: options.view,
  });
};
