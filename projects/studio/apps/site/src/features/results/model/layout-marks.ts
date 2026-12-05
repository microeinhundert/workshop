import { Array, Chunk, Number, Option, Tuple } from 'effect';

import type { LayoutElementId } from '#src/features/drafts/model/layout-element-id.ts';
import type { SubmittedLayoutRow } from '#src/features/drafts/model/submitted-layout-row.ts';
import { type BoxRect, boxRect } from '#src/features/results/model/layout-boxes.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * How far a box's number tag reaches, as a share of the image's width: about a tag's width where the overview is drawn
 * at its narrowest, so two tags whose corners lie closer than this would cover each other.
 */
const TAG_REACH = 0.07;

/**
 * The hues that tell boxes apart, taken in turn by the boxes' numbers.
 */
const LAYOUT_TONES = Tuple.make('--color-layout-first', '--color-layout-second', '--color-layout-third', '--color-layout-fourth', '--color-layout-fifth');

/**
 * A layout row with its number, counted from one in the order of the prompt.
 */
export interface NumberedLayoutRow {
  readonly number: number;
  readonly row: SubmittedLayoutRow;
}

/**
 * Where one numbered box lands on the image, in the image's own pixels: its row's id and number, its rect, and how
 * many tag widths its number tag moves along its top edge, clear of the tags of the boxes before it.
 */
export interface LayoutMark {
  readonly id: LayoutElementId;
  readonly number: number;
  readonly rect: BoxRect;
  readonly shift: number;
}

/**
 * Every row of a layout with its number.
 */
export const numberedRows = (layout: readonly SubmittedLayoutRow[]): readonly NumberedLayoutRow[] => {
  return Array.map(layout, (row, index) => {
    return {
      number: index + 1,
      row,
    };
  });
};

/**
 * The numbered row of a layout whose id a tag names, as a citation of it in the prompt draws it, or none.
 */
export const numberedRow = (layout: readonly SubmittedLayoutRow[], tag: string) => {
  return Array.findFirst(numberedRows(layout), (numbered) => {
    return numbered.row.id === tag;
  });
};

/**
 * The hue of the box with the given number as the `--layout-tone` custom property, for its box, its row's pin and the
 * chips citing it; the hues repeat once every one is taken.
 */
export const layoutTone = (number: number) => {
  const tone = Option.getOrElse(Array.get(LAYOUT_TONES, (number - 1) % LAYOUT_TONES.length), () => {
    return Array.headNonEmpty(LAYOUT_TONES);
  });

  return {
    '--layout-tone': `var(${tone})`,
  };
};

/**
 * Where a box's number tag would stand: the box's rect and how many tag reaches it is moved along its top edge.
 */
type TagPlace = Pick<LayoutMark, 'rect' | 'shift'>;

/**
 * Whether two tags would cover each other, each at its own place.
 */
const covers = (mark: TagPlace, place: TagPlace, reach: number) => {
  const isNear = Number.between({
    maximum: reach,
    minimum: -reach,
  });

  return isNear(place.rect.x + place.shift * reach - (mark.rect.x + mark.shift * reach)) && isNear(place.rect.y - mark.rect.y);
};

/**
 * How many tag reaches the tag of a box moves along its top edge, from the given place on, until it covers none of
 * the tags placed before it, stopping at the box's right edge when the box has no room left.
 */
const clearShift = (placed: Chunk.Chunk<LayoutMark>, place: TagPlace, reach: number): number => {
  const isCovering = Chunk.some(placed, (mark) => {
    return covers(mark, place, reach);
  });

  if (!isCovering || (place.shift + 2) * reach > place.rect.width) {
    return place.shift;
  }

  return clearShift(
    placed,
    {
      ...place,
      shift: place.shift + 1,
    },
    reach,
  );
};

/**
 * The boxes a layout places on the image, numbered like its rows, each with its number tag clear of the tags of the
 * boxes before it; a row that removes an element has no box.
 */
export const layoutMarks = (layout: readonly SubmittedLayoutRow[], dimensions: Dimensions): readonly LayoutMark[] => {
  const reach = dimensions.width * TAG_REACH;

  const rects = Array.getSomes(
    Array.map(numberedRows(layout), ({ number, row }) => {
      return Option.map(Option.fromNullOr(row.tgtBbox), (box) => {
        return {
          id: row.id,
          number,
          rect: boxRect(box, dimensions),
        };
      });
    }),
  );

  const placed = Array.reduce(rects, Chunk.empty<LayoutMark>(), (before, mark) => {
    return Chunk.append(before, {
      ...mark,
      shift: clearShift(
        before,
        {
          rect: mark.rect,
          shift: 0,
        },
        reach,
      ),
    });
  });

  return Chunk.toReadonlyArray(placed);
};
