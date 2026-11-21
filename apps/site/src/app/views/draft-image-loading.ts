import { Effect, Record } from 'effect';

import { textOr } from '#src/shared/lib/present-text.ts';
import type { ImageReference } from '#src/shared/model/images.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * A reference image of a read draft, still in storage.
 */
type StoredReference = ImageReference & {
  readonly asset: StoredAsset;
};

/**
 * Reads a saved reference image and attaches its bytes under its slot.
 */
const loadImage = Effect.fnUntraced(function* ([slot, { asset, ...reference }]: readonly [string, StoredReference]) {
  const bytes = yield* asset.readBytes;

  return [
    slot,
    {
      ...reference,
      data: bytes,
      mime: textOr(reference.mime, asset.mime),
    },
  ] as const;
});

/**
 * Attaches the bytes of every reference image of a read draft, one at a time to bound memory use.
 */
export const loadDraftImages = Effect.fnUntraced(function* <
  Draft extends {
    readonly images: Record.ReadonlyRecord<string, StoredReference>;
  },
>(draft: Draft) {
  const images = yield* Effect.forEach(Record.toEntries(draft.images), loadImage, {
    concurrency: 1,
  });

  return {
    ...draft,
    images: Record.fromEntries(images),
  };
});
