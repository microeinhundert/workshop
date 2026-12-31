import { Array, Function, Number, Option, Struct } from 'effect';

import type { PlaceId } from '#src/features/map/model/place-id.ts';

/**
 * Where something stands on the map.
 */
export interface Box {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/**
 * A box with the ID of what stands there.
 */
interface PlacedBox {
  readonly box: Box;
  readonly id: PlaceId;
}

/**
 * Boxes that stand together, and where the lowest of them ends.
 */
interface Stack {
  readonly bottom: number;
  readonly boxes: readonly PlacedBox[];
}

/**
 * What can stand anywhere: it says where its boxes are once it knows its upper edge.
 */
export type Part = (top: number) => Stack;

/**
 * A column of the map.
 */
export interface Column {
  readonly left: number;
  readonly width: number;
}

/**
 * One box, as high as it is said to be.
 */
export const single = (id: PlaceId, { left, width }: Column, height: number): Part => {
  return (top) => {
    const bottom = top + height;

    return {
      bottom,
      boxes: [
        {
          box: {
            bottom,
            left,
            right: left + width,
            top,
          },
          id,
        },
      ],
    };
  };
};

/**
 * Parts one under another, with a gap between each two.
 */
export const below = (parts: readonly Part[], gap: number): Part => {
  return (top) => {
    const [, stacks] = Array.mapAccum(parts, top, (start, part) => {
      const stack = part(start);

      return [stack.bottom + gap, stack];
    });

    return {
      bottom: Option.match(Array.last(stacks), {
        onNone: Function.constant(top),
        onSome: Struct.get('bottom'),
      }),
      boxes: Array.flatMap(stacks, Struct.get('boxes')),
    };
  };
};

/**
 * Two parts side by side, both from the same upper edge.
 */
export const besideFromTop = (left: Part, right: Part): Part => {
  return (top) => {
    const first = left(top);
    const second = right(top);

    return {
      bottom: Number.max(first.bottom, second.bottom),
      boxes: [...first.boxes, ...second.boxes],
    };
  };
};

/**
 * Two parts side by side, the middle of one as high as that of the other.
 */
export const besideCentred = (left: Part, right: Part): Part => {
  return (top) => {
    const first = left(0).bottom;
    const second = right(0).bottom;
    const height = Number.max(first, second);

    return {
      bottom: top + height,
      boxes: [...left(top + (height - first) / 2).boxes, ...right(top + (height - second) / 2).boxes],
    };
  };
};
