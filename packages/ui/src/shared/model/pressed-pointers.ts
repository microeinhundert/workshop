import { Array, Option } from 'effect';

import type { ScreenPoint } from '#src/shared/model/zoom-view.ts';

/**
 * A pointer pressed on a host, and where it is.
 */
export interface Pointer {
  readonly id: number;
  readonly point: ScreenPoint;
}

/**
 * The pointers pressed on a host, in the order they were pressed.
 */
export type PressedPointers = readonly Pointer[];

/**
 * The move of one pressed pointer: where it came from, and every pressed pointer before and after it.
 */
export interface PointerMove {
  readonly after: PressedPointers;
  readonly before: PressedPointers;
  readonly from: ScreenPoint;
}

/**
 * The pressed pointer with an id, if there is one.
 */
const pressedAs = (pressed: PressedPointers, id: number): Option.Option<Pointer> => {
  return Array.findFirst(pressed, (pointer) => {
    return pointer.id === id;
  });
};

/**
 * The pointers with the one of the same id replaced in its place.
 */
const placed = (pressed: PressedPointers, next: Pointer): PressedPointers => {
  return Array.map(pressed, (pointer) => {
    if (pointer.id !== next.id) {
      return pointer;
    }

    return next;
  });
};

/**
 * The pointers once one is pressed.
 */
export const press = (pressed: PressedPointers, pointer: Pointer): PressedPointers => {
  if (Option.isSome(pressedAs(pressed, pointer.id))) {
    return placed(pressed, pointer);
  }

  return Array.append(pressed, pointer);
};

/**
 * The pointers once one is lifted.
 */
export const release = (pressed: PressedPointers, id: number): PressedPointers => {
  return Array.filter(pressed, (pointer) => {
    return pointer.id !== id;
  });
};

/**
 * The move of a pointer to where it is now; absent for a pointer that is not pressed.
 */
export const moveTo = (pressed: PressedPointers, next: Pointer): Option.Option<PointerMove> => {
  return Option.map(pressedAs(pressed, next.id), ({ point }) => {
    return {
      after: placed(pressed, next),
      before: pressed,
      from: point,
    };
  });
};
