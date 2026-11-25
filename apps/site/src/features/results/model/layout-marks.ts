import { Array, Number, Option, Tuple } from 'effect';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import type { LayoutElementId } from '#src/features/drafts/model/layout-element-id.ts';
import { type BoxRect, boxRect } from '#src/features/results/model/layout-boxes.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * How large a box's numbered marker is, as a share of the image's width, the side the overview is sized by.
 */
const MARKER_SHARE = 0.026;

/**
 * How far a marker's centre sits in from its box's top and left edges, in radii.
 */
const MARKER_INSET = 1.5;

/**
 * How far apart two markers' centres must be, in radii, for neither to cover the other's number.
 */
const MARKER_CLEARANCE = 2.2;

/**
 * How far a marker moves along its box's top edge, in radii, when it would cover a marker placed before it.
 */
const MARKER_STEP = 2.5;

/**
 * How round a box's corners are, in marker radii, before the box's own size caps them.
 */
const CORNER_SHARE = 0.6;

/**
 * The hues that tell boxes apart, taken in turn by the boxes' numbers.
 */
const LAYOUT_TONES = Tuple.make('--color-layout-first', '--color-layout-second', '--color-layout-third', '--color-layout-fourth', '--color-layout-fifth');

/**
 * A layout row with its number, counted from one in the order of the prompt.
 */
export interface NumberedLayoutRow {
  readonly number: number;
  readonly row: PromptLayoutRow;
}

/**
 * The numbered marker of a box: a circle tucked into the box's top-left corner, in the image's own pixels.
 */
interface LayoutMarker {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
}

/**
 * Where one numbered box lands on the image, in the image's own pixels: its row's id and number, its rect, the radius
 * of its rounded corners, and its marker.
 */
export interface LayoutMark {
  readonly corner: number;
  readonly id: LayoutElementId;
  readonly marker: LayoutMarker;
  readonly number: number;
  readonly rect: BoxRect;
}

/**
 * Every row of a layout with its number.
 */
export const numberedRows = (layout: readonly PromptLayoutRow[]): readonly NumberedLayoutRow[] => {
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
export const numberedRow = (layout: readonly PromptLayoutRow[], tag: string) => {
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
 * The radius of a box's numbered marker in the image's own pixels, so it reads at the same size on any image the
 * overview fits to its width, portrait or landscape.
 */
const markerRadius = ({ width }: Dimensions) => {
  return width * MARKER_SHARE;
};

/**
 * The marker of a box, tucked into its top-left corner.
 */
const markerOf = (rect: BoxRect, radius: number): LayoutMarker => {
  return {
    cx: rect.x + radius * MARKER_INSET,
    cy: rect.y + radius * MARKER_INSET,
    radius,
  };
};

/**
 * How round a box's corners are: a share of the marker's radius, but never past a quarter of the box's shorter side.
 */
const cornerOf = ({ height, width }: BoxRect, radius: number) => {
  return Number.min(radius * CORNER_SHARE, Number.min(height, width) / 4);
};

/**
 * Whether two markers would cover each other's numbers.
 */
const overlaps = (marker: LayoutMarker, other: LayoutMarker) => {
  const reach = marker.radius * MARKER_CLEARANCE;

  return (marker.cx - other.cx) ** 2 + (marker.cy - other.cy) ** 2 < reach ** 2;
};

/**
 * The marker moved along its box's top edge until it covers none of the markers placed before it, or stopped at the
 * box's right edge when the box has no room left.
 */
const clearMarker = (placed: readonly LayoutMark[], marker: LayoutMarker, rect: BoxRect): LayoutMarker => {
  const next = marker.cx + marker.radius * MARKER_STEP;

  const covers = Array.some(placed, (mark) => {
    return overlaps(marker, mark.marker);
  });

  if (!covers || next + marker.radius > rect.x + rect.width) {
    return marker;
  }

  return clearMarker(
    placed,
    {
      ...marker,
      cx: next,
    },
    rect,
  );
};

/**
 * The marks placed so far with the given mark added, its marker moved clear of theirs.
 */
const placeMark = (placed: readonly LayoutMark[], mark: LayoutMark) => {
  return Array.append(placed, {
    ...mark,
    marker: clearMarker(placed, mark.marker, mark.rect),
  });
};

/**
 * The boxes a layout places on the image, numbered like its rows, each with rounded corners and its marker clear of
 * the markers of the boxes before it; a row that removes an element has no box.
 */
export const layoutMarks = (layout: readonly PromptLayoutRow[], dimensions: Dimensions): readonly LayoutMark[] => {
  const radius = markerRadius(dimensions);

  const marks = Array.map(numberedRows(layout), ({ number, row }) => {
    return Option.map(Option.fromNullOr(row.tgtBbox), (box): LayoutMark => {
      const rect = boxRect(box, dimensions);

      return {
        corner: cornerOf(rect, radius),
        id: row.id,
        marker: markerOf(rect, radius),
        number,
        rect,
      };
    });
  });

  return Array.reduce(Array.getSomes(marks), Array.empty<LayoutMark>(), placeMark);
};
