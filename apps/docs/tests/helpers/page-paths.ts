import { Array, pipe, String } from 'effect';

import { docsSource } from '#src/shared/lib/docs-source.ts';

/**
 * The paths of the landing page and of every docs page, below the base path.
 */
export const pagePaths = (): readonly string[] => {
  return [
    '',
    ...Array.map(docsSource.getPages(), (page) => {
      return `${pipe(page.url, String.slice(1))}/`;
    }),
  ];
};
