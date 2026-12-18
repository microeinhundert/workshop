import { Array } from 'effect';

import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * A changeset of the given id that bumps each named package by a patch.
 */
export const patchOf = (id: string, names: readonly string[]): PendingChangeset => {
  return {
    id,
    releases: Array.map(names, (name) => {
      return {
        name,
        type: 'patch',
      };
    }),
    summary: `Change ${id}.`,
  };
};
