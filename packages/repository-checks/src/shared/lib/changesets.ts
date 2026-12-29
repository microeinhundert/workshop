import { pipe, String } from 'effect';

/**
 * Whether a path is a changeset, a file of the root's `.changeset/`.
 */
export const isChangeset = (path: string): boolean => {
  return pipe(path, String.startsWith('.changeset/'));
};
