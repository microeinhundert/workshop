import { VirtualListScrollTarget, type VirtualListScrollTo } from '@effect/ui-kit';
import { Array, Function, Option } from 'effect';

import { type JustifiedRow, justifiedRows, rowHolding } from '#src/shared/model/justified-rows.ts';

/**
 * The gap between two cells of a row and between two rows, in pixels: the `--space-1` token the stylesheet lays them
 * out with.
 */
const CELL_GAP = 4;

/**
 * What the rows of a justified grid are cut from: its items, the key and the aspect ratio of each, the height a row
 * aims at, how many items to draw before it is measured, and the key of the item to keep in range, if any.
 */
export interface JustifiedRowItems<Item> {
  readonly initialCount: number;
  readonly items: readonly Item[];
  readonly keepKey: Option.Option<string>;
  readonly keyOf: (item: Item) => string;
  readonly ratioOf: (item: Item) => number;
  readonly rowHeight: number;
}

/**
 * The rows the items take at a width.
 */
export const rowsAt = <Item>(props: JustifiedRowItems<Item>, width: number) => {
  return justifiedRows({
    gap: CELL_GAP,
    ratios: Array.map(props.items, props.ratioOf),
    rowHeight: props.rowHeight,
    width,
  });
};

/**
 * The keys of a row's items.
 */
const rowItemKeys = <Item>(props: JustifiedRowItems<Item>, row: JustifiedRow) => {
  return Array.map(props.items.slice(row.start, row.end), props.keyOf);
};

/**
 * The key of a row: the key of the item to keep in range when the row holds it, so a request to scroll to that row
 * stays the same however the rows are cut, and otherwise the key of its first item.
 */
export const rowKey = <Item>(props: JustifiedRowItems<Item>, row: JustifiedRow) => {
  const keys = rowItemKeys(props, row);

  const keptKey = Option.filter(props.keepKey, (key) => {
    return Array.contains(keys, key);
  });

  return Option.getOrElse(Option.orElse(keptKey, Function.constant(Array.head(keys))), () => {
    return `row-${row.start}`;
  });
};

/**
 * The kit's scroll request prop for the row that holds the item of the key to keep in range, if any: the row is keyed
 * by that item ({@link rowKey}), so the request leaves the row where it is when it already is in full view and stays
 * the same as the grid is resized.
 */
const scrollToKept = <Item>(props: JustifiedRowItems<Item>) => {
  return Option.match(props.keepKey, {
    onNone: Function.constant({}),
    onSome: (key) => {
      const scrollTo: VirtualListScrollTo = {
        align: 'nearest',
        id: key,
        target: VirtualListScrollTarget.Key({
          key,
        }),
      };

      return {
        scrollTo,
      };
    },
  });
};

/**
 * How many rows to draw before the grid is measured: those that hold the first `initialCount` items.
 */
const initialRows = (rows: readonly JustifiedRow[], initialCount: number) => {
  return rowHolding(rows, initialCount - 1) + 1;
};

/**
 * The kit's props for a list of the rows: one key and one exact size per row, its height and the gap below it, and the
 * rows of the first items to draw before it is measured.
 */
export const rowListProps = <Item>(props: JustifiedRowItems<Item>, rows: readonly JustifiedRow[]) => {
  return {
    initialCount: initialRows(rows, props.initialCount),
    itemSize: props.rowHeight + CELL_GAP,
    keys: Array.map(rows, (row) => {
      return rowKey(props, row);
    }),
    measure: false,
    sizes: Array.map(rows, (row) => {
      return row.height + CELL_GAP;
    }),
    ...scrollToKept(props),
  };
};
