import { Array, Function, Number, Option, pipe, Tuple } from 'effect';

/**
 * What a justified layout is cut from: the aspect ratio (width over height) of each item in order, the width the rows
 * fill, the height a row aims at and the gap between two items of a row, in pixels.
 */
export interface JustifiedLayout {
  readonly gap: number;
  readonly ratios: readonly number[];
  readonly rowHeight: number;
  readonly width: number;
}

/**
 * One row of a justified layout: a span of its items and how tall it is drawn.
 */
export interface JustifiedRow {
  /**
   * The index the items of the row run up to, excluded.
   */
  readonly end: number;
  readonly height: number;
  /**
   * Whether the items are stretched to fill the width, which every row is but a last one too short to fill it.
   */
  readonly isFilled: boolean;
  /**
   * The index of the first item of the row.
   */
  readonly start: number;
}

/**
 * The decimals a row's height keeps: a hundredth of a pixel, so rows read the same in every engine.
 */
const HEIGHT_PRECISION = 2;

/**
 * The narrowest aspect ratio an item is laid out at, so an item of no width, or of a ratio that is not known, still
 * takes a sliver of its row.
 */
const MINIMUM_RATIO = 0.1;

/**
 * An item's aspect ratio as the layout uses it: at least {@link MINIMUM_RATIO}.
 */
const positiveRatio = (ratio: number) => {
  return Number.max(ratio, MINIMUM_RATIO);
};

/**
 * The items of a row, as a span of their indexes.
 */
interface RowSpan {
  /**
   * The index the items run up to, excluded.
   */
  readonly end: number;
  /**
   * The index of the first item.
   */
  readonly start: number;
}

/**
 * The sum of the ratios of the items before `index`, from the running sums of the ratios.
 */
const ratiosBefore = (sums: readonly number[], index: number) => {
  return Option.getOrElse(Array.get(sums, index), Function.constant(0));
};

/**
 * The height at which the items of a span fill the width, their gaps left out, given the running sums of the ratios
 * (`sums[i]` is the sum of the first `i`).
 */
const fillingHeight = (layout: JustifiedLayout, sums: readonly number[], span: RowSpan) => {
  const ratioSum = ratiosBefore(sums, span.end) - ratiosBefore(sums, span.start);
  const gaps = layout.gap * (span.end - span.start - 1);

  return Number.round((layout.width - gaps) / ratioSum, HEIGHT_PRECISION);
};

/**
 * The end of the row that starts at `start`, if its items fill the width before the items run out: the first item at
 * which they fill it no taller than the row height.
 */
const filledEnd = (layout: JustifiedLayout, sums: readonly number[], start: number) => {
  return Array.findFirst(Array.range(start + 1, layout.ratios.length), (end) => {
    const height = fillingHeight(layout, sums, {
      end,
      start,
    });

    return height <= layout.rowHeight;
  });
};

/**
 * The row that starts at `start`: its items run until they fill the width ({@link filledEnd}), or to the last item,
 * which leaves the row at the row height, unstretched.
 */
const rowFrom = (layout: JustifiedLayout, sums: readonly number[], start: number): JustifiedRow => {
  return Option.match(filledEnd(layout, sums, start), {
    onNone: () => {
      return {
        end: layout.ratios.length,
        height: layout.rowHeight,
        isFilled: false,
        start,
      };
    },
    onSome: (end) => {
      return {
        end,
        height: fillingHeight(layout, sums, {
          end,
          start,
        }),
        isFilled: true,
        start,
      };
    },
  });
};

/**
 * The items of a gallery cut into rows of one height each, whose widths come from the items' aspect ratios: each row
 * fills the width, its items keeping their ratios, at the height nearest under the row height, and a last row too short
 * to fill the width stays at the row height.
 */
export const justifiedRows = (layout: JustifiedLayout): readonly JustifiedRow[] => {
  const sums = Array.scan(Array.map(layout.ratios, positiveRatio), 0, Number.sum);

  return Array.unfold(0, (start) => {
    return pipe(
      start,
      Option.liftPredicate((first) => {
        return first < layout.ratios.length;
      }),
      Option.map((first) => {
        const row = rowFrom(layout, sums, first);

        return Tuple.make(row, row.end);
      }),
    );
  });
};

/**
 * The index of the row that holds the item at `index`, or the last row's for an index past the items.
 */
export const rowHolding = (rows: readonly JustifiedRow[], index: number) => {
  return Option.getOrElse(
    Array.findFirstIndex(rows, (row) => {
      return index < row.end;
    }),
    () => {
      return Number.max(0, rows.length - 1);
    },
  );
};
