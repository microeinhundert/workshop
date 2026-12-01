import type { View } from '@effect/ui';
import { VirtualList, VirtualListScrollTarget, type VirtualListScrollTo } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { Array, Function, Option, pipe } from 'effect';

import { FocusCell } from '#src/shared/ui/virtual-grid/focus-cell.ts';

/**
 * The height in pixels each cell adds to the grid until the grid is measured, when the kit's `VirtualList` takes every
 * cell for a row of its own: about a square cell's side shared out across its row, which is near 40px at three cells
 * across a phone and at eight across a wide screen, so the room held for the cells left out of a server render is
 * close to theirs.
 */
const UNMEASURED_CELL_SHARE = 40;

/**
 * What a cell is told of its grid as it is drawn: whether the page is scrolling, so a cell that comes into range
 * because of the scroll can tell itself from one that joined the items.
 */
export interface VirtualGridCellState {
  readonly isScrolling: boolean;
}

/**
 * The cell a grid keeps in range: its key, the id of the request, which the grid scrolls to again whenever it
 * changes, since the kit drops a request equal to the last, and whether the cell takes focus as it is drawn (`refocus`).
 */
export interface VirtualGridKeep {
  readonly id: number;
  readonly key: string;
  readonly refocus: boolean;
}

/**
 * The request that scrolls the cell to keep into range, leaving it where it is when it already is in full view.
 */
const keptInRange = ({ id, key }: VirtualGridKeep): VirtualListScrollTo => {
  return {
    align: 'nearest',
    id,
    target: VirtualListScrollTarget.Key({
      key,
    }),
  };
};

/**
 * What a cell is told of the list the kit draws it in.
 */
const cellState = (virtualList: { readonly scrolling: boolean }): VirtualGridCellState => {
  return {
    isScrolling: virtualList.scrolling,
  };
};

/**
 * The kit's scroll request prop for the cell of the key to keep in range, if any.
 */
const scrollToKept = (keep: Option.Option<VirtualGridKeep>) => {
  return Option.match(keep, {
    onNone: Function.constant({}),
    onSome: (kept) => {
      return {
        scrollTo: keptInRange(kept),
      };
    },
  });
};

/**
 * Whether the cell of a key is the cell to keep and takes focus as it is drawn.
 */
const isRefocused = (keep: Option.Option<VirtualGridKeep>, key: string) => {
  return Option.exists(keep, (kept) => {
    return kept.refocus && kept.key === key;
  });
};

/**
 * Props of {@link VirtualGridCell}: whether the cell takes focus as it is drawn.
 */
interface VirtualGridCellProps {
  readonly refocus: boolean;
}

/**
 * Options of {@link VirtualGridCell}: the cell's key and its props.
 */
interface VirtualGridCellOptions {
  readonly key: string;
  readonly props: VirtualGridCellProps;
}

/**
 * The `<div>` of the cell of a key, which hands focus to its link as it is drawn when its props say so.
 */
const VirtualGridCell = <Msg>(h: Html.H<Msg>, options: VirtualGridCellOptions) => {
  const cell = h.div.key(options.key);

  if (options.props.refocus) {
    return cell.onMount(FocusCell());
  }

  return cell;
};

/**
 * Props of {@link VirtualGrid}: the class of the CSS grid it lays its cells out in, its items, the key of each, how
 * many of the first it draws before it is measured, as on the server, and the cell it keeps in range, if any.
 */
export interface VirtualGridProps<Item> {
  readonly class: string;
  readonly initialCount: number;
  readonly items: readonly Item[];
  readonly keep: Option.Option<VirtualGridKeep>;
  readonly keyOf: (item: Item) => string;
}

/**
 * The kit's props for the list of a grid: its first cells, the room of an unmeasured cell, the key of each item and the
 * scroll request that keeps a cell in range, if any.
 */
const listProps = <Item>({ initialCount, items, keep, keyOf }: VirtualGridProps<Item>) => {
  return {
    initialCount,
    itemSize: UNMEASURED_CELL_SHARE,
    keys: Array.map(items, keyOf),
    ...scrollToKept(keep),
  };
};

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
 * Options of {@link VirtualGrid}: its `key` among the grids of one view, the content of the cell of an item (`cell`),
 * which is also told what the grid is doing, the message it sends when the page scrolls to its end (`onReachEnd`), if
 * any, and its `props`.
 */
export interface VirtualGridOptions<Msg, Item, Requirements> {
  readonly cell: (item: Item, state: VirtualGridCellState) => View.Content<Msg, Requirements>;
  readonly key: string;
  readonly onReachEnd?: Msg;
  readonly props: VirtualGridProps<Item>;
}

/**
 * A grid that draws only the cells near the visible part of the page, on Effect UI kit's `VirtualList`, and holds room
 * for the others, so the page scrolls as if every cell were there. Its `<div>` takes the caller's `class`: a CSS grid of
 * equal columns, whose columns the kit reads from the cells it draws, so the grid's breakpoints keep working. Each
 * cell is a `<div>` keyed by its item's key that holds `cell` of its item and says where it sits in the whole grid
 * (`aria-posinset`, `aria-setsize`), and the list writes its own `padding-block` for the cells left out. The server, and
 * a host that runs no mounts, draws the first `initialCount` cells. The kit keeps the focused cell drawn wherever the
 * page scrolls only while focus is inside the grid: a caller that moves focus out, such as to a modal, and back keeps
 * the cell drawn some other way, by naming it as `keep` while focus is out: the grid then scrolls to that cell, and
 * keeps it in range as the page resizes, until the page scrolls or the user wheels, touches, presses a key or a pointer
 * on the window, which ends the kit's pin; a new `id` of `keep` scrolls to the cell again, and pins it again, and a grid mounted afresh scrolls to `keep` at
 * once, so a caller drops `keep` when the cell is no longer to be kept. It sends `onReachEnd` each time the page scrolls to its end, so its owner can load more. With `refocus`, the kept cell hands focus to its
 * first link or button as it is drawn, for a modal that gave focus back before the cell was there. Cells put before the visible ones leave those in
 * place. It scrolls with the page.
 */
export const VirtualGrid = <Msg, Item, Requirements>(h: Html.H<Msg>, options: VirtualGridOptions<Msg, Item, Requirements>) => {
  const { items, keep, keyOf } = options.props;

  return VirtualList(h, {
    key: options.key,
    onEmit: listEvents(options.onReachEnd),
    props: listProps(options.props),
    view: (virtualList) => {
      return virtualList.list(h.div.class(options.props.class)).children(
        Array.flatMap(virtualList.items, (index) => {
          return Array.get(items, index).pipe(
            Option.map((item) => {
              return virtualList
                .item({
                  element: VirtualGridCell(h, {
                    key: keyOf(item),
                    props: {
                      refocus: isRefocused(keep, keyOf(item)),
                    },
                  }),
                  index,
                })
                .children(options.cell(item, cellState(virtualList)));
            }),
            Option.toArray,
          );
        }),
      );
    },
  });
};
