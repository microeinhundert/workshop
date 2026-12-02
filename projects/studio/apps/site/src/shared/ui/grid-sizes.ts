import { LookupTable } from '@microeinhundert/effect-kit';

import type { TileGridLayout } from '#src/shared/ui/tile-grid/tile-grid.ts';

import breakpoints from '@microeinhundert/studio-ui/shared/ui/styles/breakpoints.module.css';

/**
 * The width a tile of each tile grid layout is drawn at, by viewport, matching its columns: an edge-to-edge image tile
 * is a third of a phone, then a quarter, a fifth, a sixth and an eighth of the screen; a tile in the centered column is
 * a third of the column, which is the screen less its gutters on a phone and `--size-column` (760px) wide beyond that;
 * a folder cover is half a phone, then a third, a quarter and a fifth of the screen.
 */
export const TILE_GRID_SIZES = LookupTable.make<TileGridLayout, string>({
  column: 'min(34vw, 254px)',
  folders: `${breakpoints['wide-desktop']} 20vw, ${breakpoints['from-laptop']} 25vw, ${breakpoints['from-tablet']} 33vw, 50vw`,
  images: `${breakpoints['wide-desktop']} 13vw, ${breakpoints['from-desktop']} 17vw, ${breakpoints['from-laptop']} 20vw, ${breakpoints['from-tablet']} 25vw, 34vw`,
});

/**
 * The width a viewer slide's ambient backdrop is drawn at: an edge-to-edge grid tile's width, so the blurred backdrop
 * reuses the preview the grid already loaded for that image instead of fetching another.
 */
export const SLIDE_BACKDROP_SIZES = TILE_GRID_SIZES.get('images');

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
