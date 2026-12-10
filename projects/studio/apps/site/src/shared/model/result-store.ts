import { Context, type Option } from 'effect';

import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { Dimensions, ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { PreviewKey } from '#src/shared/model/preview-key.ts';
import type { AssetMetadata, ByteRange, StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * Port that stores generated images and their cached previews: full and ranged reads, metadata, writes and removal.
 */
export interface ResultStore {
  readonly get: (ref: GenerationRef, range?: ByteRange) => Operation<Option.Option<StoredAsset>>;
  readonly getPreview: (ref: GenerationRef, key: PreviewKey) => Operation<Option.Option<StoredAsset>>;
  readonly head: (ref: GenerationRef) => Operation<Option.Option<AssetMetadata>>;
  readonly previewInfo: (ref: GenerationRef, version: string) => Operation<Option.Option<Dimensions>>;
  readonly put: (ref: GenerationRef, value: ImageBytes) => Operation<void>;
  readonly putPreview: (ref: GenerationRef, key: PreviewKey, value: ImageBytes) => Operation<void>;
  readonly remove: (ref: GenerationRef) => Operation<void>;
  readonly removePreviews: (ref: GenerationRef) => Operation<void>;
  readonly savePreviewInfo: (ref: GenerationRef, version: string, value: Dimensions) => Operation<void>;
}

/**
 * The signed-in user's result image store. Request-scoped: each request provides the one bound to its own user, so use
 * cases resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Results extends Context.Service<Results, ResultStore>()('@microeinhundert/studio-site/shared/model/result-store/Results') {}
