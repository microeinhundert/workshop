import { Component, Mount } from '@effect/ui';
import { Effect, Function, Option, Predicate } from 'effect';

/**
 * What a cell hands focus to: its first link or button.
 */
const FOCUSABLE = 'a[href], button';

/**
 * Whether focus is in a dialog: a modal whose close has started keeps it until it gives focus back a frame later, and
 * focus in another open dialog, popover or drawer (each a `<dialog>`) stays there, as the kit's own close leaves it.
 */
const isFocusInDialog = (document: Document): boolean => {
  return Option.exists(Option.fromNullishOr(document.activeElement), (active) => {
    return Predicate.isNotNullish(active.closest('dialog'));
  });
};

/**
 * Hands focus to the first link or button of a cell, without scrolling, unless focus is in a dialog: a cell drawn while
 * the modal's close starts is the one the modal gives focus back to itself, and focus in another dialog stays there.
 */
export const focusCell = (node: HTMLElement): void => {
  if (isFocusInDialog(node.ownerDocument)) {
    return;
  }

  Option.match(Option.fromNullishOr(node.querySelector<HTMLElement>(FOCUSABLE)), {
    onNone: Function.constVoid,
    onSome: (target) => {
      target.focus({
        preventScroll: true,
      });
    },
  });
};

/**
 * Hands focus to the cell it is mounted on as the cell is drawn (`focusCell`). A grid that keeps a cell in range
 * through the close of a modal may draw it only after the modal gave focus back, so the cell takes focus itself when it
 * appears.
 */
export const FocusCell = Mount.make('FocusCell', {}, (node: HTMLElement) => {
  return Effect.sync(() => {
    focusCell(node);
  }).pipe(Effect.as(Component.noop));
});
