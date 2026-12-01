import { Effect } from 'effect';

/**
 * An empty element at the end of the test document's body for as long as the scope lives, for a browser suite to
 * mount its view in; it leaves the document as the scope closes, also when an assertion failed.
 */
export const documentContainer = Effect.acquireRelease(
  Effect.sync(() => {
    const element = document.createElement('div');

    document.body.append(element);

    return element;
  }),
  (element) => {
    return Effect.sync(() => {
      element.remove();
    });
  },
);
