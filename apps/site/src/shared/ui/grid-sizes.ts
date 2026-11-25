import breakpoints from '@studio/ui/styles/breakpoints.module.css';

/**
 * The width a square tile of an edge-to-edge image grid is drawn at, by viewport: a third of a phone, then a quarter, a fifth, a
 * sixth and an eighth of the screen as the grid gains columns.
 */
export const IMAGE_TILE_SIZES = `${breakpoints['wide-desktop']} 13vw, ${breakpoints['from-desktop']} 17vw, ${breakpoints['from-laptop']} 20vw, ${breakpoints['from-tablet']} 25vw, 34vw`;

/**
 * The width a square tile of a grid in a page's centered column is drawn at: a third of the column, which is the
 * screen less its gutters on a phone and `--size-column` (760px) wide beyond that.
 */
export const COLUMN_TILE_SIZES = 'min(34vw, 254px)';

/**
 * The width a group's folder cover is drawn at, by viewport: half a phone, then a third, a quarter and a fifth of the
 * screen as the folders gain columns.
 */
export const FOLDER_COVER_SIZES = `${breakpoints['wide-desktop']} 20vw, ${breakpoints['from-laptop']} 25vw, ${breakpoints['from-tablet']} 33vw, 50vw`;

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
