import { Function, Predicate } from 'effect';

/**
 * Keeps a story from taking the focus where the page round it holds its frame `inert`, as a page does that shows the
 * story as a picture. `inert` keeps a reader out of the frame, but not a script in it: a story that focuses something
 * by itself or in its `play` would pull the reader away from what they read. Everywhere else nothing changes.
 */
export const leaveFocusOutside = (): void => {
  const isInert = Predicate.isNotNullish(frameElement?.closest('[inert]'));

  if (isInert) {
    Object.defineProperty(HTMLElement.prototype, 'focus', {
      configurable: true,
      value: Function.constVoid,
      writable: true,
    });
  }
};
