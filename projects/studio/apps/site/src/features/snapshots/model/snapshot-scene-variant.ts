import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import type { SnapshotDownloadVariant } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { ByteSize, Option, Predicate, Result } from 'effect';

import { MAX_ATTACHMENT_BYTES, MAX_IMAGE_PIXELS } from '#src/features/drafts/model/image-size-limits.ts';
import { DownloadTooLarge, SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';

/**
 * A size in bytes in whole mebibytes, rounded up, so that a size over the limit never reads as the limit itself
 * (9 MiB and one byte is `10 MiB`).
 */
const binarySize = (bytes: number) => {
  const mebibytes = Math.ceil(ByteSize.toUnit(ByteSize.bytes(bytes), 'MiB'));

  return ByteSize.format(ByteSize.mebibytes(BigInt(mebibytes)), {
    precision: 0,
    unit: 'MiB',
  });
};

/**
 * Pixels in a megapixel.
 */
const PIXELS_PER_MEGAPIXEL = 1_000_000;

/**
 * What a scene's file is held to before anything is fetched: the size its provider states in bytes, when it states one,
 * and its size in pixels.
 */
interface SceneFileFacts {
  readonly bytes: number | undefined;
  readonly height: number;
  readonly width: number;
}

/**
 * Why a file does not fit a scene, in words, naming the limit it exceeds, or none when it fits: its stated size in bytes
 * against the attachment cap, then its pixels against the pixel limit.
 */
const excess = (name: string, { bytes, height, width }: SceneFileFacts): Option.Option<string> => {
  if (Predicate.isNotUndefined(bytes) && bytes > MAX_ATTACHMENT_BYTES) {
    return Option.some(`its ${name} is ${binarySize(bytes)}, over the ${binarySize(MAX_ATTACHMENT_BYTES)} limit`);
  }

  if (width * height > MAX_IMAGE_PIXELS) {
    return Option.some(`its ${name} is ${width} × ${height} pixels, over the ${MAX_IMAGE_PIXELS / PIXELS_PER_MEGAPIXEL}-megapixel limit`);
  }

  return Option.none();
};

/**
 * The refusal of a snapshot none of whose files fits a scene: the message names the snapshot and each limit its files
 * exceed.
 */
const tooLarge = (detail: SnapshotDetail, reasons: string) => {
  return SnapshotDownloadRefusedError.make({
    message: `Snapshot ${detail.id} is too large to attach as a scene: ${reasons}.`,
    reason: DownloadTooLarge.make(),
  });
};

/**
 * The file a snapshot is attached as a scene from, decided before anything is fetched from what the detail states: the
 * original when it fits the attachment size and pixel limits, else the preview when that fits, else the refusal that names
 * the snapshot and the limits.
 */
export const requireSceneVariant = (detail: SnapshotDetail): Result.Result<SnapshotDownloadVariant, SnapshotDownloadRefusedError> => {
  const original = excess('original', {
    bytes: detail.download?.bytes,
    ...detail.original,
  });

  if (Option.isNone(original)) {
    return Result.succeed('original');
  }

  const preview = excess('preview', {
    bytes: undefined,
    ...detail.preview,
  });

  if (Option.isNone(preview)) {
    return Result.succeed('preview');
  }

  return Result.fail(tooLarge(detail, `${original.value}, and ${preview.value}`));
};
