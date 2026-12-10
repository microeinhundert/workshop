import { Context, type Option } from 'effect';

import type { ImageId } from '#src/shared/model/identifiers.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { PreviewKey } from '#src/shared/model/preview-key.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * Port that stores the signed-in user's uploaded reference images by id, each written once under a fresh id and never
 * replaced, and the previews rendered from them by versioned key. An upload is removed, with its previews, only once
 * nothing names it (`ImageNames`); removing one that is not stored succeeds.
 */
export interface ImageStore {
  readonly get: (id: ImageId) => Operation<Option.Option<StoredAsset>>;
  readonly getPreview: (id: ImageId, key: PreviewKey) => Operation<Option.Option<StoredAsset>>;
  readonly put: (id: ImageId, value: ImageBytes) => Operation<void>;
  readonly putPreview: (id: ImageId, key: PreviewKey, value: ImageBytes) => Operation<void>;
  readonly remove: (id: ImageId) => Operation<void>;
}

/**
 * The signed-in user's uploaded image store. Request-scoped: each request provides the one bound to its own user, so
 * use cases resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Images extends Context.Service<Images, ImageStore>()('@microeinhundert/studio-site/features/drafts/model/image-store/Images') {}
