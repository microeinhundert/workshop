import { Effect } from 'effect';

import tokens from '#src/shared/ui/styles/tokens.module.css';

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
