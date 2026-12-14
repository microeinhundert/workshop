import { Effect, MutableRef } from 'effect';

import type { PreviewPreparing } from '#src/features/generations/model/preview-preparation.ts';

/**
 * A preparation that prepares the previews of the first result it is asked for and skips every later one, so a check
 * of several generations in one request renders the previews of at most one; the others render on first request.
 */
export const preparingOnce = (preparation: PreviewPreparing): PreviewPreparing => {
  const isSpent = MutableRef.make(false);

  return {
    prepare: (ref) => {
      return Effect.suspend(() => {
        if (MutableRef.getAndSet(isSpent, true)) {
          return Effect.void;
        }

        return preparation.prepare(ref);
      });
    },
  };
};
