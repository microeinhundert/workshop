import { Array, Option, pipe } from 'effect';

import { drawnText } from '#src/features/map/lib/drawn-text.ts';
import { type Frame, narrower } from '#src/features/map/lib/frame.ts';
import type { MapLink } from '#src/features/map/model/flow-map-description.ts';
import { inRows, type Piece, withRoom } from '#src/features/map/model/piece.ts';
import { onGround, surface } from '#src/features/map/model/shapes.ts';

/**
 * The colours of a chip.
 */
interface ChipColors {
  readonly ground: string;
  readonly ink: string;
}

/**
 * A text on a small ground of its own.
 */
const chip = ({ look: { size } }: Frame, text: Piece, color: string): Piece => {
  return onGround(
    withRoom(text, {
      above: size('space-line'),
      below: size('space-line'),
      beside: size('space-word'),
    }),
    {
      color,
      edge: Option.none(),
      radius: size('radius-mark'),
      shadows: [],
    },
  );
};

/**
 * The marks of the links of a block. They lead nowhere in an image, but say which links there are.
 */
export const drawnMarks = (frame: Frame, links: readonly MapLink[], { ground, ink }: ChipColors): Option.Option<Piece> => {
  const gap = frame.look.size('space-chip');

  return pipe(
    links,
    Array.map(({ mark }) => {
      const text = drawnText(frame, mark, {
        color: ink,
        step: 'caption',
        weight: 500,
      });

      return chip(frame, text, ground);
    }),
    Option.liftPredicate(Array.isReadonlyArrayNonEmpty),
    Option.map(
      inRows({
        gap,
        isSpread: false,
        rowGap: gap,
        width: frame.width,
      }),
    ),
  );
};

/**
 * The dot before what stands over a title.
 */
const dot = (diameter: number, color: string): Piece => {
  return {
    draw: (left, top) => {
      return surface({
        color,
        height: diameter,
        left,
        radius: diameter / 2,
        top,
        width: diameter,
      });
    },
    height: diameter,
    width: diameter,
  };
};

/**
 * What stands over the title of a block, after a dot.
 */
export const drawnStatus = (frame: Frame, text: string, color: string): Piece => {
  const { size } = frame.look;
  const gap = size('space-word');
  const mark = dot(size('dot-size'), color);

  const words = drawnText(narrower(frame, mark.width + gap), text, {
    color,
    step: 'detail',
    weight: 500,
  });

  const row = inRows([mark, words], {
    gap,
    isSpread: false,
    rowGap: 0,
    width: frame.width,
  });

  return withRoom(row, {
    below: gap,
  });
};

/**
 * What needs a look.
 */
export const drawnWarning = (frame: Frame, text: string): Piece => {
  const { color, size } = frame.look;
  const beside = size('space-word');

  const words = drawnText(narrower(frame, 2 * beside), text, {
    color: color('color-on-alarm'),
    step: 'caption',
    weight: 600,
  });

  return withRoom(chip(frame, words, color('color-alarm')), {
    above: beside,
  });
};
