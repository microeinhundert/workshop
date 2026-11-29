import type { AnimateArgs } from '#src/shared/ui/motion/motion.ts';

/**
 * The args a card is first drawn with: rising into place at its first slot.
 */
export const ENTERING: AnimateArgs = {
  enter: 'rise',
  isLeaving: false,
  layout: '0',
};
