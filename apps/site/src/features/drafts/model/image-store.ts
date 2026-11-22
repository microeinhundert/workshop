import { Context, type Option } from 'effect';

import type { ImageId } from '#src/shared/model/identifiers.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * Port that stores the signed-in user's uploaded reference images by id.
 */
export interface ImageStore {
  readonly get: (id: ImageId) => Operation<Option.Option<StoredAsset>>;
  readonly put: (id: ImageId, value: ImageBytes) => Operation<void>;
}

/**
 * The signed-in user's uploaded image store. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Images extends Context.Service<Images, ImageStore>()('@studio/site/features/drafts/model/image-store/Images') {}
