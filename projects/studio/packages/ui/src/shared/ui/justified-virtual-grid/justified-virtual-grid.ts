import type { View } from '@effect/ui';
import { VirtualList } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { Array, Function, Option, pipe, Struct, type Types } from 'effect';

import type { JustifiedRow } from '#src/shared/model/justified-rows.ts';
import { rowKey, rowListProps, rowsAt } from '#src/shared/ui/justified-virtual-grid/justified-row-list.ts';
import { MeasuredWidth } from '#src/shared/ui/measured-width/measured-width.ts';
import { SCROLLING_GRID, type VirtualGridCellState } from '#src/shared/ui/virtual-grid/virtual-grid.ts';

import styles from '#src/shared/ui/justified-virtual-grid/justified-virtual-grid.module.css';

/**
 * Props of {@link JustifiedVirtualGrid}: those of the square virtual grid, the aspect ratio (width over height) of each
 * item, the height a row aims at, and the width the grid is taken to have until it is measured, as on the server.
 */
export interface JustifiedVirtualGridProps<Item> {
  readonly class: string;
  readonly estimatedWidth: number;
  readonly initialCount: number;
  readonly items: readonly Item[];
  readonly keepKey: Option.Option<string>;
  readonly keyOf: (item: Item) => string;
  readonly ratioOf: (item: Item) => number;
  readonly rowHeight: number;
}

/**
 * Options of {@link JustifiedVirtualGrid}.
 */
export interface JustifiedVirtualGridOptions<Msg, Item, Requirements> {
  /**
   * The content of the cell of an item, which is also told what the grid is doing.
   */
  readonly cell: (item: Item, state: VirtualGridCellState) => View.Content<Msg, Requirements>;
  /**
   * The key of the grid among the grids of one view.
   */
  readonly key: string;
  /**
   * The message the grid sends when the page scrolls to its end, if any.
   */
  readonly onReachEnd?: Msg;
  /**
   * The props of the grid.
   */
  readonly props: JustifiedVirtualGridProps<Item>;
}

/**
 * What the grid's list sends for its events: `onReachEnd` for a scroll once the page shows the grid's end, and nothing
 * otherwise.
 */
const listEvents = <Msg>(onReachEnd: Msg | undefined) => {
  return {
    Scrolled: ({ atEnd }: { readonly atEnd: boolean }) => {
      return pipe(Option.fromUndefinedOr(onReachEnd), Option.filter(Function.constant(atEnd)), Option.getOrUndefined);
    },
  };
};

/**
 * Options of {@link JustifiedVirtualGridCells} and {@link JustifiedVirtualGridRow}: the grid's cell content, and the
 * grid's props with the row it draws and whether the page is scrolling.
 */
interface JustifiedVirtualGridCellsOptions<Msg, Item, Requirements> {
  readonly cell: (item: Item, state: VirtualGridCellState) => View.Content<Msg, Requirements>;
  readonly props: JustifiedVirtualGridProps<Item> & {
    readonly isScrolling: boolean;
    readonly row: JustifiedRow;
  };
}

/**
 * The cells of one row, in reading order: each a `<div>` keyed by its item's key that takes a share of the row's
 * width in proportion to its item's aspect ratio.
 */
const JustifiedVirtualGridCells = <Msg, Item, Requirements>(h: Html.H<Msg>, options: JustifiedVirtualGridCellsOptions<Msg, Item, Requirements>) => {
  const { props } = options;

  return Array.map(props.items.slice(props.row.start, props.row.end), (item) => {
    return h.div
      .key(props.keyOf(item))
      .attrs({
        'data-key': props.keyOf(item),
        role: 'cell',
      })
      .class(styles.cell)
      .style({
        '--justified-cell-ratio': String(props.ratioOf(item)),
      })
      .children(
        options.cell(item, {
          isScrolling: props.isScrolling,
        }),
      );
  });
};

/**
 * The `<div>` of one row, keyed by the row, as tall as the row, saying whether its cells fill the width and holding
 * them.
 */
const JustifiedVirtualGridRow = <Msg, Item, Requirements>(h: Html.H<Msg>, options: JustifiedVirtualGridCellsOptions<Msg, Item, Requirements>) => {
  const { row } = options.props;

  return h.div
    .key(rowKey(options.props, row))
    .attrs({
      'data-filled': String(row.isFilled),
      role: 'row',
    })
    .class(styles.row)
    .style({
      '--justified-row-height': `${row.height}px`,
    })
    .children(...JustifiedVirtualGridCells(h, options));
};

/**
 * Options of {@link JustifiedVirtualGridList}: the grid's, and the grid's props with the width its frame has.
 */
interface JustifiedVirtualGridListOptions<Msg, Item, Requirements> {
  readonly cell: (item: Item, state: VirtualGridCellState) => View.Content<Msg, Requirements>;
  readonly key: string;
  readonly onReachEnd?: Msg;
  /**
   * The frame part its width is measured on.
   */
  readonly parts: {
    readonly frame: View.Part<'div', Types.Mutable<readonly []>>;
  };
  readonly props: JustifiedVirtualGridProps<Item> & {
    readonly width: number;
  };
}

/**
 * The rows the items take at the grid's width, on the kit's `VirtualList`, which draws only the rows near the visible
 * part of the page inside the measured frame, and takes no pointer while the page scrolls (`SCROLLING_GRID`).
 */
const JustifiedVirtualGridList = <Msg, Item, Requirements>(h: Html.H<Msg>, options: JustifiedVirtualGridListOptions<Msg, Item, Requirements>) => {
  const { props } = options;
  const rows = rowsAt(props, props.width);

  return VirtualList(h, {
    key: options.key,
    onEmit: listEvents(options.onReachEnd),
    props: rowListProps(props, rows),
    view: (virtualList) => {
      const drawnRows = Array.getSomes(
        Array.map(virtualList.items, (index) => {
          return Option.map(Array.get(rows, index), (row) => {
            return virtualList.item({
              element: JustifiedVirtualGridRow(h, {
                cell: options.cell,
                props: {
                  ...props,
                  isScrolling: virtualList.scrolling,
                  row,
                },
              }),
              index,
            });
          });
        }),
      );

      return virtualList.table(options.parts.frame(h.div.class(props.class).attr('role', 'table'))).children(virtualList.list(h.div.class(virtualList.scrolling && SCROLLING_GRID).attr('role', 'rowgroup')).children(drawnRows));
    },
  });
};

/**
 * A gallery whose items keep their aspect ratio: it cuts them into rows of one height each that fill its width, the
 * last row unstretched ({@link justifiedRows}), and draws only the rows near the visible part of the page, on Effect UI
 * kit's `VirtualList`, holding room for the others, so the page scrolls as if every row were there. It measures its own
 * width (`MeasuredWidth`) and cuts the rows again when it changes; the server, and a host that runs no mounts, cuts
 * them at `estimatedWidth` and draws the rows of the first `initialCount` items, holding the room the others take at
 * that width. Its `<div>` takes the caller's `class` and is a table of rows (`role="table"`), each row says where it
 * sits among all the rows (`aria-rowindex`), and its cells (`role="cell"`) follow in reading order, so Tab moves
 * through them as they read. It sends `onReachEnd` each time the page scrolls to its end, so its owner can load more.
 * Like the square grid, it scrolls to the cell of `keepKey` and keeps it in range until the page scrolls. It scrolls
 * with the page.
 */
export const JustifiedVirtualGrid = <Msg, Item, Requirements>(h: Html.H<Msg>, options: JustifiedVirtualGridOptions<Msg, Item, Requirements>) => {
  return MeasuredWidth(h, {
    key: options.key,
    props: {
      estimatedWidth: options.props.estimatedWidth,
    },
    view: (measuredWidth) => {
      return JustifiedVirtualGridList(h, {
        ...Struct.pick(options, ['cell', 'key', 'onReachEnd']),
        parts: {
          frame: measuredWidth.frame,
        },
        props: {
          ...options.props,
          width: measuredWidth.width,
        },
      });
    },
  });
};
