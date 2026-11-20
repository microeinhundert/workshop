import { Context, type Option } from 'effect';

import type { GenerationRef } from '@/shared/model/identifiers';
import type { Dimensions, ImageBytes } from '@/shared/model/images';
import type { Operation } from '@/shared/model/operation';
import type { AssetMetadata, ByteRange, StoredAsset } from '@/shared/model/stored-asset';

/**
 * Port that stores generated images and their cached previews: full and ranged reads, metadata, writes and removal.
 */
export interface ResultStore {
  readonly get: (ref: GenerationRef, range?: ByteRange) => Operation<Option.Option<StoredAsset>>;
  readonly getPreview: (ref: GenerationRef, key: string) => Operation<Option.Option<StoredAsset>>;
  readonly head: (ref: GenerationRef) => Operation<Option.Option<AssetMetadata>>;
  readonly previewInfo: (ref: GenerationRef, version: string) => Operation<Option.Option<Dimensions>>;
  readonly put: (ref: GenerationRef, value: ImageBytes) => Operation<void>;
  readonly putPreview: (ref: GenerationRef, key: string, value: ImageBytes) => Operation<void>;
  readonly remove: (ref: GenerationRef) => Operation<void>;
  readonly removePreviews: (ref: GenerationRef) => Operation<void>;
  readonly savePreviewInfo: (ref: GenerationRef, version: string, value: Dimensions) => Operation<void>;
}

/**
 * The signed-in user's result image store. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Results extends Context.Service<Results, ResultStore>()('flux-person-compose-studio/shared/model/result-store/Results') {}
