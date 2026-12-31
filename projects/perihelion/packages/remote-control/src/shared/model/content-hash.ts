// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

/**
 * What the stage asks for a file by: the SHA-256 of what the file holds, in 64 small
 * hexadecimal digits. Each kind of file brands its own, so that the IDs of two kinds cannot be swapped.
 */
export const ContentHash = Schema.String.check(
  Schema.isPattern(/^[\da-f]{64}$/u, {
    expected: '64 digits, 0 to 9 and a to f',
  }),
);
