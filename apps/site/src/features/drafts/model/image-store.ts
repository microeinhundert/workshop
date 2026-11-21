import type { ImageBytes } from '@studio/shared/model/images.ts';
import type { Operation } from '@studio/shared/model/operation.ts';
import type { StoredAsset } from '@studio/shared/model/stored-asset.ts';
import { Context, type Option } from 'effect';

/**
 * Port that stores the signed-in user's uploaded reference images by id.
 */
export interface ImageStore {
  readonly get: (id: string) => Operation<Option.Option<StoredAsset>>;
  readonly put: (id: string, value: ImageBytes) => Operation<void>;
}

/**
 * The signed-in user's uploaded image store. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Images extends Context.Service<Images, ImageStore>()('@studio/site/features/drafts/model/image-store/Images') {}
