import type { Types } from 'effect';
import { createMixin } from 'remix/component';

/**
 * Arguments of {@link modal}: whether the dialog is shown. Remix demands a mutable argument tuple.
 */
type ModalArguments = Types.Mutable<readonly [open: boolean]>;

/**
 * Mixin that shows its `<dialog>` host as a modal while `open` is true and closes it otherwise, after each commit.
 * Opening moves focus into the dialog, to its `autofocus` element.
 */
export const modal = createMixin<HTMLDialogElement, ModalArguments>(
  (handle) => {
    return (open) => {
      handle.queueTask((dialog) => {
        if (open && !dialog.open) {
          dialog.showModal();
        }

        if (!open && dialog.open) {
          dialog.close();
        }
      });

      return handle.element;
    };
  },
  {
    ssr: false,
  },
);
