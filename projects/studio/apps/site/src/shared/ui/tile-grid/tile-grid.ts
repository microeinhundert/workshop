import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/tile-grid/tile-grid.module.css';

/**
 * The layouts of the tile grid: image tiles as wide as the screen, image tiles in a page's centered column, and group
 * folders.
 */
export type TileGridLayout = 'column' | 'folders' | 'images';

/**
 * Props of {@link TileGrid}: the layout of its tiles.
 */
export interface TileGridProps {
  readonly layout: TileGridLayout;
}

/**
 * Options of {@link TileGrid}.
 */
export interface TileGridOptions {
  /**
   * The props of {@link TileGrid}.
   */
  readonly props: TileGridProps;
}

/**
 * The class of the tile grid in a layout, for a grid another primitive draws, such as a virtual grid.
 */
export const tileGridClass = (layout: TileGridLayout) => {
  return styles[layout];
};

/**
 * The one grid every listing of tiles is laid out in: square image tiles as wide as the screen or in a page's centered
 * column, or group folders; the caller chains the tiles. Each layout's columns per screen width match the width its
 * tiles' images are drawn at (`TILE_GRID_SIZES`).
 */
export const TileGrid = <Msg>(h: Html.H<Msg>, options: TileGridOptions) => {
  return h.div.class(tileGridClass(options.props.layout));
};
