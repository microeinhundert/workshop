import { Effect } from 'effect';

import type { RangeImageSource, StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * A stored asset as the ranged source an image codec reads. Nothing is read from storage until the source is read, so
 * a renderer decides when the bytes enter memory.
 */
export const assetSource = ({ readBytes, size }: StoredAsset): RangeImageSource => {
  return {
    read: (offset, length) => {
      return Effect.map(readBytes, (data) => {
        return data.subarray(offset, offset + length);
      });
    },
    size,
  };
};
