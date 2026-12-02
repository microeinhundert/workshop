import { assert, describe, it } from '@effect/vitest';
import { SnapshotDetailSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { ByteSize, Option, pipe, Result, String } from 'effect';

import { requireSceneVariant } from '#src/features/snapshots/model/snapshot-scene-variant.ts';
import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The detail of a photograph whose original is stated to be of the given size in bytes, and whose preview is over the
 * pixel limit, so that the original alone decides whether a file fits a scene.
 */
const originalOf = (bytes: number) => {
  const detail = commonsSnapshotDetail(7);

  return SnapshotDetailSchema.make({
    ...detail,
    download: {
      bytes,
      url: detail.download?.url ?? '',
    },
    preview: {
      ...detail.preview,
      height: 4000,
      width: 5000,
    },
  });
};

describe('The scene variant of a snapshot', () => {
  it('rounds the size of an original just over the limit up, so it never reads as the limit itself', () => {
    const refusal = requireSceneVariant(originalOf(ByteSize.toNumberUnsafe(ByteSize.mebibytes(9)) + 1)).pipe(Result.getFailure, Option.getOrThrow);

    assert.include(refusal.message, 'its original is 10 MiB, over the 9 MiB limit');
  });

  it('refuses an original stated near the largest safe integer as too large, naming its size, rather than dying', () => {
    const refusal = requireSceneVariant(originalOf(Number.MAX_SAFE_INTEGER)).pipe(Result.getFailure, Option.getOrThrow);

    assert.deepStrictEqual([refusal.reason._tag, pipe(refusal.message, String.includes('MiB, over the 9 MiB limit'))], ['DownloadTooLarge', true]);
  });
});
