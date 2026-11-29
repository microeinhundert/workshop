import { Effect } from 'effect';

import tokens from '#src/shared/ui/styles/tokens.module.css';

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

/**
 * The Studio's tokens on the test document's root for as long as the scope lives, for a suite whose view reads them,
 * such as a sheet's size and stacking.
 */
export const studioTokens = Effect.acquireRelease(
  Effect.sync(() => {
    document.documentElement.classList.add(tokens.tokens);
  }),
  () => {
    return Effect.sync(() => {
      document.documentElement.classList.remove(tokens.tokens);
    });
  },
);
