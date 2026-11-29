import { MutableRef } from 'effect';

/**
 * A reload that records how often it was called.
 */
export const countedReload = () => {
  const reloads = MutableRef.make(0);

  return {
    reload: () => {
      MutableRef.increment(reloads);
    },
    reloads,
  };
};
