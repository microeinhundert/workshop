import { Array, Number, Predicate } from 'effect';

/**
 * What the height of a story's box is kept in.
 */
const SHOWN_HEIGHT = '--shown-height';

/**
 * The height of a story on a docs page whose box is as high as what it shows, and until that is known as high as a
 * button with its room. A story that fills a window says how high that is in `parameters.docs.story.height`.
 */
export const FITTED_HEIGHT = `var(${SHOWN_HEIGHT}, 6.25rem)`;

/**
 * The least height of a box, in pixels: a line of text with room round it.
 */
const LEAST_HEIGHT = 64;

/**
 * The height of the window a story is drawn in, in pixels, of which its box shows what is filled. A part may take its
 * size from the window's height, so in a window as low as itself it would be smaller than it ever is.
 */
const WINDOW_HEIGHT = 600;

/**
 * The frame of a story on a docs page, by what Storybook names it.
 */
const STORY_FRAME = 'iframe[id^="iframe--"]';

/**
 * Makes the box round a frame as high as the page in it, or as the window where the page is higher.
 */
const fitStory = ({ contentDocument, parentElement }: HTMLIFrameElement) => {
  const filled = contentDocument?.documentElement.offsetHeight ?? 0;

  parentElement?.style.setProperty(
    SHOWN_HEIGHT,
    `${Number.clamp(filled, {
      maximum: WINDOW_HEIGHT,
      minimum: LEAST_HEIGHT,
    })}px`,
  );
};

/**
 * Gives a story a window of its own height behind its box.
 */
const openWindow = ({ parentElement, style }: HTMLIFrameElement) => {
  style.setProperty('height', `${WINDOW_HEIGHT}px`);
  parentElement?.style.setProperty('overflow', 'clip');
};

/**
 * Keeps the box of every story below an element as high as what it shows, whenever that changes, until what it gives
 * back is called.
 */
export const fitStories = (root: HTMLElement): (() => void) => {
  /**
   * The frames of the stories without a height of their own that are there now.
   */
  const framesNow = () => {
    return Array.filter(Array.fromIterable(root.querySelectorAll<HTMLIFrameElement>(STORY_FRAME)), ({ parentElement }) => {
      return parentElement?.style.height === FITTED_HEIGHT;
    });
  };

  const pages = new ResizeObserver(() => {
    Array.forEach(framesNow(), fitStory);
  });

  /**
   * Follows the pages in the frames, each of which comes once its story is near the reader.
   */
  const watch = () => {
    Array.forEach(framesNow(), (frame) => {
      openWindow(frame);

      if (Predicate.isNotNull(frame.contentDocument)) {
        pages.observe(frame.contentDocument.documentElement);
      }
    });
  };

  // A frame tells only itself that it has loaded, so it is heard on the way down.
  root.addEventListener('load', watch, {
    capture: true,
  });

  return () => {
    root.removeEventListener('load', watch, {
      capture: true,
    });
    pages.disconnect();
  };
};
