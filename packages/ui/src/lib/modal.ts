import { MutableRef, Option, type Types } from 'effect';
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

/**
 * Creates the memory of what a modal shows: given what it should show now, it returns that, or while there is nothing
 * the last thing it showed, so the content stays in place while the close transition plays out instead of emptying the
 * dialog at once.
 */
export const createModalContent = <Content>() => {
  const shown = MutableRef.make(Option.none<Content>());

  return (current: Option.Option<Content>): Option.Option<Content> => {
    return MutableRef.updateAndGet(shown, (last) => {
      return Option.orElse(current, () => {
        return last;
      });
    });
  };
};
