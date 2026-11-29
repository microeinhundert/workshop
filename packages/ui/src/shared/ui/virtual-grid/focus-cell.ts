import { Component, Mount } from '@effect/ui';
import { Effect, Function, Option } from 'effect';

/**
 * What a cell hands focus to: its first link or button.
 */
const FOCUSABLE = 'a[href], button';

/**
 * Hands focus to the first link or button of the cell it is mounted on, as the cell is drawn. A grid that keeps a cell
 * in range through the close of a modal draws it only after the modal gave focus back, so the cell takes focus itself
 * when it appears.
 */
export const FocusCell = Mount.make('FocusCell', {}, (node: HTMLElement) => {
  return Effect.sync(() => {
    Option.match(Option.fromNullishOr(node.querySelector<HTMLElement>(FOCUSABLE)), {
      onNone: Function.constVoid,
      onSome: (target) => {
        target.focus();
      },
    });
  }).pipe(Effect.as(Component.noop));
});
