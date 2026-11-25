import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/shared/ui/tile-grid/tile-grid.module.css';

/**
 * The layouts of the tile grid: image tiles as wide as the screen, image tiles in a page's centered column, and group
 * folders.
 */
export type TileGridLayout = 'column' | 'folders' | 'images';

/**
 * Props of {@link TileGrid}: the tiles it lays out, and the layout it gives them.
 */
interface TileGridProps {
  readonly children?: RemixNode;
  readonly layout: TileGridLayout;
}

/**
 * The one grid every listing of tiles is laid out in, loaded or still a skeleton: square image tiles as wide as the
 * screen or in a page's centered column, or group folders. Each layout's columns per screen width match the width its
 * tiles' images are drawn at (`TILE_GRID_SIZES`).
 */
export const TileGrid = (handle: Handle<TileGridProps>) => {
  return () => {
    const { children, layout } = handle.props;

    return <div class={styles[layout]}>{children}</div>;
  };
};
