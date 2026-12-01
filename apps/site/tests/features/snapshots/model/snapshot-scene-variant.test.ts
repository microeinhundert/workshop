import { assert, describe, it } from '@effect/vitest';
import { SnapshotDetailSchema } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { ByteSize, Option, Result } from 'effect';

import { requireSceneVariant } from '#src/features/snapshots/model/snapshot-scene-variant.ts';
import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The detail of a photograph whose original is stated to be one byte over 9 MiB, the attachment limit, and whose preview
 * is over the pixel limit, so that neither fits a scene.
 */
const justOverTheLimit = () => {
  const detail = commonsSnapshotDetail(7);

  return SnapshotDetailSchema.make({
    ...detail,
    download: {
      bytes: ByteSize.toNumberUnsafe(ByteSize.mebibytes(9)) + 1,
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
    const refusal = requireSceneVariant(justOverTheLimit()).pipe(Result.getFailure, Option.getOrThrow);

    assert.include(refusal.message, 'its original is 10 MiB, over the 9 MiB limit');
  });
});
