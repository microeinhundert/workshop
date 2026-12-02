import { Effect } from 'effect';

import type { RangeImageSource } from '#src/shared/model/stored-asset.ts';

/**
 * Bytes held in memory as the ranged source an image codec reads.
 */
export const memorySource = (data: Uint8Array): RangeImageSource => {
  return {
    read: (offset, length) => {
      return Effect.succeed(data.subarray(offset, offset + length));
    },
    size: data.length,
  };
};
