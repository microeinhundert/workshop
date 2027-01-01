import { Array } from 'effect';

import { exactly } from '#src/shared/model/exactly.ts';

/**
 * One of a few words. The page takes any other for one it does not know.
 */
export const oneOf = (words: readonly string[]) => {
  return exactly(
    (word) => {
      return Array.contains(words, word);
    },
    `Use one of these words: ${Array.join(words, ', ')}`,
  );
};
