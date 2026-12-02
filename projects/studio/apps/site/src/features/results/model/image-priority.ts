import type { PreviewPriority } from '#src/shared/model/preview-priority.ts';

/**
 * How many tiles of a grid are on screen before any scrolling, on the widest layout: three rows of eight. The server
 * draws this many tiles of each section of a virtualized grid.
 */
export const FIRST_SCREEN_TILES = 24;

/**
 * How soon the tile at a position of a grid is wanted: at once on the first screen, otherwise as it comes near.
 */
export const tilePriority = (index: number): PreviewPriority => {
  if (index < FIRST_SCREEN_TILES) {
    return 'visible';
  }

  return 'deferred';
};

/**
 * How soon the slide at a position of the viewer is wanted: first of all for the slide it shows, at once for the
 * slides a single swipe reaches, otherwise as it comes near.
 */
export const slidePriority = (index: number, shown: number): PreviewPriority => {
  if (index === shown) {
    return 'main';
  }

  if (Math.abs(index - shown) === 1) {
    return 'visible';
  }

  return 'deferred';
};

/**
 * How soon the image at a position of a group's cover is wanted: first of all for the newest, which leads the cover,
 * and at once for the others beside it.
 */
export const coverPriority = (index: number): PreviewPriority => {
  if (index === 0) {
    return 'main';
  }

  return 'visible';
};
