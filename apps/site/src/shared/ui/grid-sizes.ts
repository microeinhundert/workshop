import breakpoints from '@studio/ui/styles/breakpoints.module.css';

/**
 * The layouts of the shared tile grid: image tiles as wide as the screen, image tiles in a page's centered column, and
 * group folders.
 */
export type TileGridLayout = 'column' | 'folders' | 'images';

/**
 * The width a tile of each tile grid layout is drawn at, by viewport, matching its columns: an edge-to-edge image tile
 * is a third of a phone, then a quarter, a fifth, a sixth and an eighth of the screen; a tile in the centered column is
 * a third of the column, which is the screen less its gutters on a phone and `--size-column` (760px) wide beyond that;
 * a folder cover is half a phone, then a third, a quarter and a fifth of the screen.
 */
export const TILE_GRID_SIZES = {
  column: 'min(34vw, 254px)',
  folders: `${breakpoints['wide-desktop']} 20vw, ${breakpoints['from-laptop']} 25vw, ${breakpoints['from-tablet']} 33vw, 50vw`,
  images: `${breakpoints['wide-desktop']} 13vw, ${breakpoints['from-desktop']} 17vw, ${breakpoints['from-laptop']} 20vw, ${breakpoints['from-tablet']} 25vw, 34vw`,
} satisfies Record<TileGridLayout, string>;

/**
 * The width an image of a group page's cover is drawn at: the whole screen for a single image, which the images that
 * share the cover never exceed.
 */
export const GROUP_COVER_SIZES = '100vw';

/**
 * The width a viewer slide's image is drawn at: the whole screen.
 */
export const SLIDE_SIZES = '100vw';

/**
 * The width a reference image's thumbnail is drawn at inside a prompt chip: a few text lines high.
 */
export const REFERENCE_CHIP_SIZES = '32px';

/**
 * The width a reference image is drawn at in the details' reference grid: a third of the details panel.
 */
export const REFERENCE_TILE_SIZES = '160px';

/**
 * The width the image of a result's layout overview is drawn at: the width of the details panel.
 */
export const LAYOUT_OVERVIEW_SIZES = '480px';
