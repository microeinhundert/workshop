import { Array, Function, Number, Option, pipe, Predicate } from 'effect';

/**
 * The frames of stories that have a window size of their own, by what Storybook marks them with.
 */
const SIZED_FRAME = '[data-dragging][data-scale]';

/**
 * A length of a computed style in pixels.
 */
const pixelsOf = (length: string): number => {
  return pipe(Number.Number.parseFloat(length), Option.liftPredicate(Number.Number.isFinite), Option.getOrElse(Function.constant(0)));
};

/**
 * Makes a frame that is larger than its room smaller as a whole, so that its story still has the window it asks for.
 */
const fitFrame = (frame: HTMLElement) => {
  const room = frame.parentElement;

  if (Predicate.isNull(room)) {
    return;
  }

  const { paddingBottom, paddingLeft, paddingRight } = getComputedStyle(room);
  const width = room.clientWidth - pixelsOf(paddingLeft) - pixelsOf(paddingRight);
  const height = room.clientHeight - pixelsOf(paddingBottom) - (frame.offsetTop - room.offsetTop);

  frame.style.setProperty('scale', `${Number.min(1, Number.min(width / frame.offsetWidth, height / frame.offsetHeight))}`);
};

/**
 * Keeps every frame below an element as large as fits into its room, whenever
 * either changes its size or a story comes, until what it gives back is called.
 */
export const fitFrames = (root: HTMLElement): (() => void) => {
  /**
   * The frames that are there now.
   */
  const framesNow = () => {
    return Array.fromIterable(root.querySelectorAll<HTMLElement>(SIZED_FRAME));
  };

  const sizes = new ResizeObserver(() => {
    Array.forEach(framesNow(), fitFrame);
  });

  /**
   * Follows the sizes of the frames that are there now, which also fits each at once.
   */
  const watch = () => {
    sizes.disconnect();
    Array.forEach(framesNow(), (frame) => {
      sizes.observe(frame);
      sizes.observe(frame.parentElement ?? frame);
    });
  };

  const stories = new MutationObserver(watch);

  stories.observe(root, {
    childList: true,
    subtree: true,
  });
  watch();

  return () => {
    stories.disconnect();
    sizes.disconnect();
  };
};
