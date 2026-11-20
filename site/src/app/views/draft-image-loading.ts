import { Effect, Record } from 'effect';

import type { Studio } from '@/app/lib/studio-service';
import { textOr } from '@/shared/lib/present-text';
import type { ImageReference } from '@/shared/model/images';
import type { StoredAsset } from '@/shared/model/stored-asset';

/**
 * A draft as the facade reads it, with its reference images still in storage.
 */
type ReadDraft = Effect.Success<ReturnType<Studio['read']>>;

/**
 * Reads a saved reference image and attaches its bytes under its slot.
 */
const loadImage = Effect.fnUntraced(function* ([slot, { asset, ...reference }]: readonly [string, ImageReference & { readonly asset: StoredAsset }]) {
  const bytes = yield* asset.readBytes;

  return [slot, { ...reference, data: bytes, mime: textOr(reference.mime, asset.mime) }] as const;
});

/**
 * Attaches the bytes of every reference image of a read draft, one at a time to bound memory use.
 */
export const loadDraftImages = Effect.fnUntraced(function* (draft: ReadDraft) {
  const images = yield* Effect.forEach(Record.toEntries(draft.images), loadImage, { concurrency: 1 });

  return { ...draft, images: Record.fromEntries(images) };
});
