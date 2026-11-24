import breakpoints from '@studio/ui/styles/breakpoints.module.css';

/**
 * The width a square tile of an image grid is drawn at, by viewport: a third of a phone, then a quarter, a fifth, a
 * sixth and an eighth of the screen as the grid gains columns.
 */
export const IMAGE_TILE_SIZES = `${breakpoints['wide-desktop']} 13vw, ${breakpoints['from-desktop']} 17vw, ${breakpoints['from-laptop']} 20vw, ${breakpoints['from-tablet']} 25vw, 34vw`;

/**
 * The width a group's folder cover is drawn at, by viewport: half a phone, then a third, a quarter and a fifth of the
 * screen as the folders gain columns.
 */
export const FOLDER_COVER_SIZES = `${breakpoints['wide-desktop']} 20vw, ${breakpoints['from-laptop']} 25vw, ${breakpoints['from-tablet']} 33vw, 50vw`;

/**
 * The width a viewer slide's image is drawn at: the whole screen.
 */
export const SLIDE_SIZES = '100vw';
