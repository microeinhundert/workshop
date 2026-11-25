import { Array, Number, Option } from 'effect';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import type { LayoutElementId } from '#src/features/drafts/model/layout-element-id.ts';
import { type BoxRect, boxRect } from '#src/features/results/model/layout-boxes.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * How large a box's numbered marker is, as a share of the image's longer side.
 */
const MARKER_SHARE = 0.032;

/**
 * How far apart two markers' centres must be, in radii, for neither to cover the other's number.
 */
const MARKER_CLEARANCE = 2.2;

/**
 * How far a marker moves along its box's top edge, in radii, when it would cover a marker placed before it.
 */
const MARKER_STEP = 2.4;

/**
 * How long a box's corner brackets reach along each edge, in marker radii, before the box's own size caps them.
 */
const BRACKET_REACH = 1.6;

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
export interface LayoutMarker {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
}

/**
 * Where one numbered box lands on the image, in the image's own pixels: its row's id and number, its rect, the path
 * of the brackets that mark its corners, and its marker.
 */
export interface LayoutMark {
  readonly brackets: string;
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
 * The radius of a box's numbered marker in the image's own pixels, so it reads at the same size on any image.
 */
const markerRadius = ({ height, width }: Dimensions) => {
  return Number.max(height, width) * MARKER_SHARE;
};

/**
 * The marker of a box, tucked into its top-left corner one radius and a half in from each edge.
 */
const markerOf = (rect: BoxRect, radius: number): LayoutMarker => {
  return {
    cx: rect.x + radius * 1.5,
    cy: rect.y + radius * 1.5,
    radius,
  };
};

/**
 * The SVG path of the four brackets that mark a box's corners, each reaching the given length along both edges from
 * its corner.
 */
const bracketsOf = ({ height, width, x, y }: BoxRect, reach: number) => {
  const right = x + width;
  const bottom = y + height;

  return Array.join(
    [`M${x},${y + reach}V${y}H${x + reach}`, `M${right - reach},${y}H${right}V${y + reach}`, `M${right},${bottom - reach}V${bottom}H${right - reach}`, `M${x + reach},${bottom}H${x}V${bottom - reach}`],
    '',
  );
};

/**
 * How far a box's brackets reach: a few marker radii, but never past a third of the box's shorter side.
 */
const bracketReach = ({ height, width }: BoxRect, radius: number) => {
  return Number.min(radius * BRACKET_REACH, Number.min(height, width) / 3);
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
 * The boxes a layout places on the image, numbered like its rows, each marked by its corner brackets and its marker
 * clear of the markers of the boxes before it; a row that removes an element has no box.
 */
export const layoutMarks = (layout: readonly PromptLayoutRow[], dimensions: Dimensions): readonly LayoutMark[] => {
  const radius = markerRadius(dimensions);

  const marks = Array.map(numberedRows(layout), ({ number, row }) => {
    return Option.map(Option.fromNullOr(row.tgtBbox), (box): LayoutMark => {
      const rect = boxRect(box, dimensions);

      return {
        brackets: bracketsOf(rect, bracketReach(rect, radius)),
        id: row.id,
        marker: markerOf(rect, radius),
        number,
        rect,
      };
    });
  });

  return Array.reduce(Array.getSomes(marks), Array.empty<LayoutMark>(), placeMark);
};
