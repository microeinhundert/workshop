import type { Enter } from '@studio/ui/shared/ui/motion/motion.ts';

/**
 * How a tile enters: as its grid says an image that joins the listing does, unless the page is scrolling, when the
 * tile is drawn only because the scroll brought it into range, and is simply there.
 */
export const tileEnter = (enter: Enter, isScrolling: boolean): Enter => {
  if (isScrolling) {
    return 'none';
  }

  return enter;
};
