import { Array, Effect, Queue, Stream } from 'effect';

/**
 * The element whose box is watched: anything a `ResizeObserver` can observe.
 */
type ObservedBox = Element;

/**
 * How many widths wait to be read: only the latest, since a width the element has already left is of no use.
 */
const LATEST_WIDTH = {
  bufferSize: 1,
  strategy: 'sliding',
} satisfies Parameters<typeof Stream.callback>[1];

/**
 * A stream of the width of an element's content box, in pixels: its width when the stream starts, and each width it
 * takes as it is resized, while the stream is read, leaving out a width of zero, which a hidden element has; the
 * observer goes when the stream ends.
 */
export const boxWidths = (box: ObservedBox) => {
  return Stream.callback<number>((queue) => {
    return Effect.acquireRelease(
      Effect.sync(() => {
        const observer = new ResizeObserver((entries) => {
          Array.forEach(entries, (entry) => {
            Queue.offerUnsafe(queue, entry.contentRect.width);
          });
        });

        observer.observe(box);

        return observer;
      }),
      (observer) => {
        return Effect.sync(() => {
          observer.disconnect();
        });
      },
    );
  }, LATEST_WIDTH).pipe(
    Stream.filter((width) => {
      return width > 0;
    }),
    Stream.changes,
  );
};
