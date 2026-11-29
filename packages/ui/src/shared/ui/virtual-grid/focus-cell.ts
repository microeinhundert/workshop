import { Component, Mount } from '@effect/ui';
import { Effect, Function, Option } from 'effect';

/**
 * What a cell hands focus to: its first link or button.
 */
const FOCUSABLE = 'a[href], button';

/**
 * Whether focus is still in a dialog: a modal whose close has started keeps it until it gives focus back a frame later.
 */
const isFocusInDialog = (document: Document): boolean => {
  return Option.exists(Option.fromNullishOr(document.activeElement), (active) => {
    return Option.isSome(Option.fromNullishOr(active.closest('dialog')));
  });
};

/**
 * Hands focus to the first link or button of a cell, without scrolling, unless focus is still in a dialog: a cell drawn
 * while the modal's close starts is the one the modal gives focus back to itself, with the hint of how it was closed.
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
