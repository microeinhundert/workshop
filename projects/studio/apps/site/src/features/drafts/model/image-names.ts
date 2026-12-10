import { Context } from 'effect';

import type { DraftId, ImageId } from '#src/shared/model/identifiers.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that answers whether an upload is still named: by a draft of the user, by a generation record that was not
 * deleted (a generation keeps the references it was submitted with), or by a request that claimed the given draft and
 * has no generation record yet. The answer is read in one statement, so it is one consistent view of the user's
 * records, and it leans towards naming: an upload is reported unnamed only when no body of the user's records mentions
 * its id.
 */
export interface ImageNameRegistry {
  readonly isNamed: (draftId: DraftId, imageId: ImageId) => Operation<boolean>;
}

/**
 * The signed-in user's registry of the names of their uploads. Request-scoped: each request provides the one bound to
 * its own user, so use cases resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class ImageNames extends Context.Service<ImageNames, ImageNameRegistry>()('@microeinhundert/studio-site/features/drafts/model/image-names/ImageNames') {}
