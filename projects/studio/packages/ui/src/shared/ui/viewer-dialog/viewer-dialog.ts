import { View } from '@effect/ui';
import type { AlertDialogParts } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { Option } from 'effect';

import { ModalPopup } from '#src/shared/ui/modal/modal.ts';

import styles from '#src/shared/ui/viewer-dialog/viewer-dialog.module.css';

/**
 * Options of {@link ViewerDialog}: the parts of the kit's `Dialog`.
 */
export interface ViewerDialogOptions<Msg, Content extends View.Children<Msg>> {
  readonly parts: AlertDialogParts;
  /**
   * The name of the dialog.
   */
  readonly props: string;
  /**
   * What the popup holds.
   */
  readonly view: Content;
}

/**
 * The dialog of a full-screen viewer while it is shown, named `props`: the backdrop and the popup, which takes focus as
 * the dialog opens (the kit's `initialFocus` part) and holds `view`, whose close control is the dialog's close part. It
 * grows and fades in as it opens and back out as it closes.
 */
export const ViewerDialog = <Msg, const Content extends View.Children<Msg>>(h: Html.H<Msg>, options: ViewerDialogOptions<Msg, Content>) => {
  const { parts } = options;

  return Option.match(Option.fromUndefinedOr(parts.portal(h.dialog.attr('aria-label', options.props))), {
    onNone: () => {
      return View.text('');
    },
    onSome: (portal) => {
      return portal.children(
        parts.backdrop(h.div.class(styles.backdrop)),
        parts
          .initialFocus(
            ModalPopup(h, {
              parts,
            }).class(styles.popup),
          )
          .children(options.view),
      );
    },
  });
};
